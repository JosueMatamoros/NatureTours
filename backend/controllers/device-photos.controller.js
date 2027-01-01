// Fotos del iPhone del negocio → álbum del horario, solas.
//  - Un atajo (app Atajos) corre después de cada tour y manda las fotos del día.
//  - Antes pregunta cuáles ya se procesaron (GET /known) para no subirlas dos veces.
//  - Cada foto cae en el horario según la hora en que se tomó.
//  - Se descartan las negras/blancas (bolsillo) y las idénticas a otra ya subida.
//  - Desde el 1 ene 2027 se publican solas, sin revisión: además se descartan las
//    movidas y las muy parecidas a otra (lo que antes la revisión dejaba sin marcar).
import crypto from "node:crypto";
import sharp from "sharp";
import { pool } from "../db.js";
import { r2Ready, putObject, removeObject, viewUrl } from "../utils/r2.js";
import { albumForSlot } from "./albums.controller.js";

// Memoria (Render: 512 MB): sin caché de libvips, un hilo, y una foto a la vez.
// Una foto de 48 MP descomprimida pesa ~150 MB; el atajo manda varias seguidas.
sharp.cache(false);
sharp.concurrency(1);
let queue = Promise.resolve();
const oneAtATime = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

const MAX_TOTAL_BYTES = 9.5 * 1024 ** 3;
const TZ = "America/Costa_Rica";
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

// Clave del teléfono: en app_settings solo se guarda su hash.
export async function deviceAuth(req, res, next) {
  try {
    const key = String(req.get("x-device-key") || "");
    const r = await pool.query(`SELECT value FROM app_settings WHERE key = 'photo_device_key_hash'`);
    const want = r.rows[0]?.value;
    const ok = key.length >= 20 && want && crypto.timingSafeEqual(sha(key), Buffer.from(want, "hex"));
    if (!ok) return res.status(401).type("text").send("clave incorrecta");
    return next();
  } catch (err) {
    console.error("deviceAuth error:", err);
    return res.status(500).type("text").send("error");
  }
}

const cleanRef = (s) => String(s || "").replace(/[^\w.:+\-]/g, "").slice(0, 120);

// GET /api/albums/device/known  → refs ya procesadas (texto, una por línea)
export async function deviceKnown(req, res) {
  const r = await pool.query(`SELECT ref FROM device_uploads WHERE created_at > now() - interval '3 days'`);
  return res.type("text").send(r.rows.map((x) => x.ref).join("\n") || "-");
}

// GET /api/albums/device/summary?since=ISO → resumen de la vuelta para la
// notificación del teléfono ("9 fotos nuevas del tour de las 8:00 AM…").
export async function deviceSummary(req, res) {
  try {
    const raw = String(req.query.since || "");
    const since = Number.isNaN(Date.parse(raw)) ? new Date(Date.now() - 20 * 60000) : new Date(raw);
    const r = await pool.query(
      `SELECT d.result, to_char(a.start_time, 'FMHH12:MI AM') AS slot
       FROM device_uploads d
       LEFT JOIN album_photos p ON p.id = d.photo_id
       LEFT JOIN tour_albums a ON a.id = p.album_id
       WHERE d.created_at >= $1::timestamptz - interval '1 minute'`,
      [since.toISOString()],
    );
    const up = r.rows.filter((x) => x.slot);
    const off = r.rows.filter((x) => !x.slot && x.result !== "sin-horario").length;
    if (!up.length) {
      return res.type("text").send(off ? `No hubo fotos nuevas que sirvan (${off} descartada${off === 1 ? "" : "s"}).` : "No había fotos nuevas del tour.");
    }
    const by = {};
    for (const x of up) by[x.slot] = (by[x.slot] || 0) + 1;
    const slots = Object.entries(by).map(([t, n]) => `${n} de las ${t}`).join(", ");
    const n = up.length;
    let msg = `${n} foto${n === 1 ? "" : "s"} nueva${n === 1 ? "" : "s"} para revisar en el portal (${slots}).`;
    if (off) msg += ` ${off} descartada${off === 1 ? "" : "s"} (oscuras o repetidas).`;
    return res.type("text").send(msg);
  } catch (err) {
    console.error("deviceSummary error:", err);
    return res.type("text").send("Fotos enviadas.");
  }
}

// Hash de diferencia 9×8 (64 bits) para detectar fotos casi iguales.
async function dhash(buf) {
  const px = await sharp(buf).greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let bits = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? "1" : "0";
  return BigInt("0b" + bits).toString(16).padStart(16, "0");
}
const hamming = (a, b) => {
  let v = BigInt("0x" + a) ^ BigInt("0x" + b), n = 0;
  while (v) { n += Number(v & 1n); v >>= 1n; }
  return n;
};

// Nitidez (varianza del laplaciano) y brillo promedio, sobre una copia de 800 px.
// Nítida ≈ 900–5000; movida/desenfocada < 120.
async function quality(buf) {
  const { data, info } = await sharp(buf).greyscale().resize(800, 800, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  let sum = 0, s = 0, s2 = 0, n = 0;
  for (let i = 0; i < data.length; i++) sum += data[i];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const v = data[i - 1] + data[i + 1] + data[i - w] + data[i + w] - 4 * data[i];
    s += v; s2 += v * v; n++;
  }
  const m = s / n;
  return { mean: sum / data.length, sharp: s2 / n - m * m };
}

// Horario de la foto: desde 15 min antes de que empiece el tour hasta 40 min
// después de que termina (los tours duran 2 h → hasta 2 h 40 min del inicio;
// el atajo corre a los 20 y a los 40 min de terminar). Si empatan dos tours,
// gana el que empezó más tarde y, a igual hora, la cabalgata.
async function slotFor(takenAt) {
  const r = await pool.query(
    `WITH t AS (SELECT ($1::timestamptz AT TIME ZONE '${TZ}') AS ts)
     SELECT b.tour_id, to_char(b.tour_date,'YYYY-MM-DD') AS date, to_char(b.start_time,'HH24:MI') AS time
     FROM bookings b, t
     WHERE b.status = 'paid'
       AND b.tour_date = t.ts::date
       AND (b.tour_date + b.start_time) <= t.ts + interval '15 minutes'
       AND (b.tour_date + b.start_time) >= t.ts - interval '2 hours 40 minutes'
     GROUP BY b.tour_id, b.tour_date, b.start_time
     ORDER BY b.start_time DESC, (b.tour_id = 2) DESC
     LIMIT 1`,
    [takenAt],
  );
  return r.rows[0] || null;
}

const remember = (ref, result, photoId = null) =>
  pool.query(`INSERT INTO device_uploads (ref, result, photo_id) VALUES ($1, $2, $3) ON CONFLICT (ref) DO NOTHING`, [ref, result, photoId]);

// POST /api/albums/device/photo   cuerpo = la imagen; headers X-Photo-Ref, X-Photo-Taken (ISO)
export function devicePhoto(req, res) {
  return oneAtATime(() => processDevicePhoto(req, res));
}

async function processDevicePhoto(req, res) {
  if (!r2Ready()) return res.status(503).type("text").send("fotos no configuradas");
  const ref = cleanRef(req.get("x-photo-ref"));
  let buf = req.body;
  req.body = null;
  if (!ref || !Buffer.isBuffer(buf) || buf.length < 1000) return res.status(400).type("text").send("falta la foto");
  try {
    const seen = await pool.query(`SELECT result FROM device_uploads WHERE ref = $1`, [ref]);
    if (seen.rowCount) return res.type("text").send(`ya:${seen.rows[0].result}`);

    const takenRaw = String(req.get("x-photo-taken") || "");
    const taken = Number.isNaN(Date.parse(takenRaw)) ? new Date() : new Date(takenRaw);
    const slot = await slotFor(taken.toISOString());
    if (!slot) { await remember(ref, "sin-horario"); return res.type("text").send("sin-horario"); }

    // El original se descomprime UNA sola vez: a 3000 px; lo demás sale de ahí.
    const full = await sharp(buf).rotate().resize(3000, 3000, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    buf = null;
    const small = await sharp(full.data).resize(800, 800, { fit: "inside" }).jpeg({ quality: 90 }).toBuffer();

    const q = await quality(small);
    if (q.mean < 18 || q.mean > 245) { await remember(ref, "oscura"); return res.type("text").send("oscura"); }

    const album = await albumForSlot(slot.tour_id, slot.date, slot.time);
    if (new Date(album.expires_at) <= new Date()) { await remember(ref, "vencida"); return res.type("text").send("vencida"); }

    const hash = await dhash(small);
    const others = await pool.query(`SELECT phash FROM album_photos WHERE album_id = $1 AND phash IS NOT NULL`, [album.id]);
    const closest = Math.min(64, ...others.rows.map((o) => hamming(hash, o.phash)));
    if (closest <= 2) { await remember(ref, "repetida"); return res.type("text").send("repetida"); }
    const flag = q.sharp < 120 ? "movida" : closest <= 8 ? "parecida" : null;
    if (flag) { await remember(ref, flag); return res.type("text").send(flag); }

    const tot = await pool.query(`SELECT coalesce(sum(bytes),0)::bigint AS total FROM album_photos`);
    if (Number(tot.rows[0].total) >= MAX_TOTAL_BYTES) return res.status(507).type("text").send("sin espacio");

    const thumb = await sharp(full.data).resize(600, 600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 75, mozjpeg: true }).toBuffer();

    const id = crypto.randomUUID();
    const key = `albums/${album.id}/${id}.jpg`;
    const thumbKey = `albums/${album.id}/${id}_t.jpg`;
    await putObject(key, full.data);
    await putObject(thumbKey, thumb);
    const ins = await pool.query(
      `INSERT INTO album_photos (id, album_id, key, thumb_key, width, height, bytes, uploaded_by, pending, flag, phash, taken_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Nature Tours', false, $8, $9, $10) RETURNING id`,
      [id, album.id, key, thumbKey, full.info.width, full.info.height, full.data.length + thumb.length, flag, hash, taken.toISOString()],
    );
    await remember(ref, flag || "ok", ins.rows[0].id);
    console.log(`[fotos-iphone] ${slot.date} ${slot.time} ← ${ref} (${flag || "ok"}, nitidez ${Math.round(q.sharp)})`);
    return res.type("text").send(flag || "ok");
  } catch (err) {
    console.error("devicePhoto error:", err);
    return res.status(500).type("text").send("error");
  }
}

// ─── Revisión en el portal (guías y owners) ───────────────────────────────────
async function albumIdByToken(token) {
  const r = await pool.query(`SELECT id FROM tour_albums WHERE token = $1 AND expires_at > now()`, [String(token || "")]);
  return r.rows[0]?.id || null;
}

// Aprueban las fotos del iPhone: owners (supervisor/admin) o el guía asignado a ese horario.
async function mayReview(req, albumId) {
  const g = req.guide || {};
  if (g.isSupervisor || g.isAdmin) return true;
  if (g.isViewer || !g.guideId) return false;
  const r = await pool.query(
    `SELECT 1 FROM tour_albums a JOIN slot_guides sg
       ON sg.tour_id = a.tour_id AND sg.tour_date = a.tour_date AND sg.start_time = a.start_time
     WHERE a.id = $1 AND sg.guide_id = $2 AND sg.status <> 'declined' LIMIT 1`,
    [albumId, g.guideId],
  );
  return r.rowCount > 0;
}
const NO_REVIEW = { ok: false, message: "Solo el guía de este horario o los dueños pueden aprobar las fotos" };

// GET /api/albums/:token/pending
export async function pendingPhotos(req, res) {
  try {
    const id = await albumIdByToken(req.params.token);
    if (!id) return res.status(404).json({ ok: false, message: "Álbum no encontrado" });
    if (!(await mayReview(req, id))) return res.status(403).json(NO_REVIEW);
    const r = await pool.query(
      `SELECT id, key, thumb_key, flag, taken_at FROM album_photos
       WHERE album_id = $1 AND pending AND deleted_at IS NULL ORDER BY coalesce(taken_at, created_at)`,
      [id],
    );
    const photos = await Promise.all(r.rows.map(async (p) => ({
      id: p.id, flag: p.flag, takenAt: p.taken_at,
      thumb: await viewUrl(p.thumb_key), full: await viewUrl(p.key),
    })));
    return res.json({ ok: true, photos });
  } catch (err) {
    console.error("pendingPhotos error:", err);
    return res.status(500).json({ ok: false, message: "No se pudieron cargar" });
  }
}

// POST /api/albums/:token/review  { publish: [ids], discard: [ids] }
export async function reviewPhotos(req, res) {
  try {
    const id = await albumIdByToken(req.params.token);
    if (!id) return res.status(404).json({ ok: false, message: "Álbum no encontrado" });
    if (!(await mayReview(req, id))) return res.status(403).json(NO_REVIEW);
    const ids = (v) => (Array.isArray(v) ? v.filter((x) => /^[0-9a-f-]{36}$/i.test(String(x))).slice(0, 1000) : []);
    const pub = await pool.query(
      `UPDATE album_photos SET pending = false WHERE album_id = $1 AND pending AND id = ANY($2::uuid[])`,
      [id, ids(req.body?.publish)],
    );
    const gone = await pool.query(
      `DELETE FROM album_photos WHERE album_id = $1 AND pending AND id = ANY($2::uuid[]) RETURNING key, thumb_key`,
      [id, ids(req.body?.discard)],
    );
    for (const p of gone.rows) {
      await removeObject(p.key).catch(() => {});
      await removeObject(p.thumb_key).catch(() => {});
    }
    return res.json({ ok: true, published: pub.rowCount, discarded: gone.rowCount });
  } catch (err) {
    console.error("reviewPhotos error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo guardar" });
  }
}
