// Fotos del tour: un álbum por horario (tour + fecha + hora).
//  - El guía abre "Fotos del tour" en la app → se crea el álbum y muestra el QR.
//  - Los clientes escanean, escogen su grupo, ven, suben y borran fotos.
//  - El navegador achica cada foto y la sube directo a Cloudflare R2 con un
//    link firmado (el backend no toca los archivos).
//  - Borrar es "suave": el guía puede recuperar las borradas mientras dure.
//  - A los 3 días del tour se borra todo (job diario + regla de R2 a los 4 días).
import crypto from "node:crypto";
import { pool } from "../db.js";
import { r2Ready, uploadUrl, viewUrl, removeObject, objectSize } from "../utils/r2.js";

const KEEP_DAYS = 3;
const MAX_TOTAL_BYTES = 9.5 * 1024 ** 3; // 9.5 GB (R2 gratis = 10 GB)
const MAX_PHOTO_BYTES = 8 * 1024 ** 2; // por foto ya achicada
const MAX_PER_ALBUM = 600;
const SITE = process.env.PUBLIC_SITE_URL || "https://naturetourslafortuna.com";

export const albumUrl = (token) => `${SITE}/fotos/${token}`;
const newToken = () => crypto.randomBytes(18).toString("base64url");
const clean = (s, n = 60) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

// Álbum de un horario (lo crea si no existe).
export async function albumForSlot(tourId, date, time) {
  const q = await pool.query(
    `INSERT INTO tour_albums (token, tour_id, tour_date, start_time, expires_at)
     VALUES ($1, $2, $3::date, $4::time,
             (($3::date + $4::time) AT TIME ZONE 'America/Costa_Rica') + interval '${KEEP_DAYS} days')
     ON CONFLICT (tour_id, tour_date, start_time) DO UPDATE SET tour_id = EXCLUDED.tour_id
     RETURNING *`,
    [newToken(), tourId, date, time],
  );
  return q.rows[0];
}

// Álbum de una reserva, solo si tiene fotos (para el correo de la noche).
export async function albumLinkForBooking(bookingId) {
  const q = await pool.query(
    `SELECT a.token FROM tour_albums a
     JOIN bookings b ON b.tour_id = a.tour_id AND b.tour_date = a.tour_date AND b.start_time = a.start_time
     WHERE b.id = $1 AND a.expires_at > now()
       AND EXISTS (SELECT 1 FROM album_photos p WHERE p.album_id = a.id AND p.deleted_at IS NULL AND NOT p.pending)`,
    [bookingId],
  );
  return q.rows[0] ? albumUrl(q.rows[0].token) : null;
}

async function albumByToken(token) {
  const q = await pool.query(
    `SELECT a.*, t.name AS tour_name, to_char(a.tour_date,'YYYY-MM-DD') AS date, to_char(a.start_time,'HH24:MI') AS time
     FROM tour_albums a JOIN tours t ON t.id = a.tour_id WHERE a.token = $1`,
    [String(token || "")],
  );
  return q.rows[0] || null;
}

// Grupos del horario (para que cada quien diga de cuál es).
async function groupsFor(a) {
  const q = await pool.query(
    `SELECT b.id, b.adults + b.children AS pax,
            CASE WHEN b.source = 'web' THEN pc.name ELSE b.manual_name END AS name
     FROM bookings b
     LEFT JOIN LATERAL (
       SELECT c.name FROM payments p JOIN customers c ON c.id = p.customer_id
       WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1
     ) pc ON true
     WHERE b.tour_id = $1 AND b.tour_date = $2 AND b.start_time = $3 AND b.status = 'paid'
     ORDER BY name`,
    [a.tour_id, a.tour_date, a.start_time],
  );
  // Solo el primer nombre y la inicial del apellido: "Ana M." (privacidad).
  return q.rows
    .filter((r) => r.name)
    .map((r) => {
      const [first, ...rest] = clean(r.name).split(" ");
      const last = rest.length ? ` ${rest[rest.length - 1][0].toUpperCase()}.` : "";
      return { id: r.id, name: `${first.charAt(0).toUpperCase()}${first.slice(1).toLowerCase()}${last}`, pax: Number(r.pax) };
    });
}

async function photosOf(albumId, { withDeleted = false } = {}) {
  const q = await pool.query(
    `SELECT id, key, thumb_key, width, height, uploaded_by, deleted_at, deleted_by, created_at
     FROM album_photos WHERE album_id = $1 AND NOT pending ${withDeleted ? "" : "AND deleted_at IS NULL"}
     ORDER BY created_at`,
    [albumId],
  );
  return Promise.all(q.rows.map(async (p, i) => ({
    id: p.id,
    thumb: await viewUrl(p.thumb_key),
    full: await viewUrl(p.key),
    download: await viewUrl(p.key, `nature-tours-${String(i + 1).padStart(3, "0")}.jpg`),
    width: p.width, height: p.height,
    by: p.uploaded_by || null,
    deleted: !!p.deleted_at, deletedBy: p.deleted_by || null,
  })));
}

const notReady = (res) => res.status(503).json({ ok: false, message: "Las fotos todavía no están configuradas" });

// ─── Portal del guía ──────────────────────────────────────────────────────────
// POST /api/albums/slot  { tourId, date: "YYYY-MM-DD", time: "HH:MM" }
export async function openSlotAlbum(req, res) {
  if (!r2Ready()) return notReady(res);
  const tourId = Number(req.body?.tourId);
  const date = String(req.body?.date || "");
  const time = String(req.body?.time || "");
  if (!tourId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}/.test(time)) {
    return res.status(400).json({ ok: false, message: "Falta el horario" });
  }
  try {
    // Solo tours de hoy hacia atrás y mientras el álbum siga vivo (hasta 3 días después).
    const w = await pool.query(
      `SELECT $1::date > (now() AT TIME ZONE 'America/Costa_Rica')::date AS future,
              ($1::date + $2::time + interval '${KEEP_DAYS} days') <= (now() AT TIME ZONE 'America/Costa_Rica') AS gone`,
      [date, time.slice(0, 5)],
    );
    if (w.rows[0].future) return res.status(400).json({ ok: false, message: "El álbum se abre el día del tour" });
    if (w.rows[0].gone) return res.status(410).json({ ok: false, message: "El álbum de este tour ya no está activo" });
    const a = await albumForSlot(tourId, date, time.slice(0, 5));
    const c = await pool.query(
      `SELECT count(*) FILTER (WHERE deleted_at IS NULL AND NOT pending)::int AS photos, count(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS deleted,
              count(*) FILTER (WHERE deleted_at IS NULL AND pending)::int AS pending
       FROM album_photos WHERE album_id = $1`,
      [a.id],
    );
    return res.json({ ok: true, token: a.token, url: albumUrl(a.token), expiresAt: a.expires_at, ...c.rows[0] });
  } catch (err) {
    console.error("openSlotAlbum error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo abrir el álbum" });
  }
}

// POST /api/albums/:token/restore  → recupera todas las borradas (guía)
export async function restorePhotos(req, res) {
  try {
    const a = await albumByToken(req.params.token);
    if (!a) return res.status(404).json({ ok: false, message: "No existe" });
    const r = await pool.query(`UPDATE album_photos SET deleted_at = NULL, deleted_by = NULL WHERE album_id = $1 AND deleted_at IS NOT NULL`, [a.id]);
    return res.json({ ok: true, restored: r.rowCount });
  } catch (err) {
    console.error("restorePhotos error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo recuperar" });
  }
}

// ─── Página pública /fotos/:token ─────────────────────────────────────────────
// GET /api/albums/public/:token
export async function getAlbum(req, res) {
  if (!r2Ready()) return notReady(res);
  try {
    const a = await albumByToken(req.params.token);
    if (!a) return res.status(404).json({ ok: false, message: "Álbum no encontrado" });
    const expired = new Date(a.expires_at) <= new Date();
    return res.json({
      ok: true,
      album: { tourName: a.tour_name, date: a.date, time: a.time, expiresAt: a.expires_at, expired },
      groups: expired ? [] : await groupsFor(a),
      photos: expired ? [] : await photosOf(a.id),
    });
  } catch (err) {
    console.error("getAlbum error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo cargar el álbum" });
  }
}

async function openAlbum(req, res) {
  if (!r2Ready()) { notReady(res); return null; }
  const a = await albumByToken(req.params.token);
  if (!a) { res.status(404).json({ ok: false, message: "Álbum no encontrado" }); return null; }
  if (new Date(a.expires_at) <= new Date()) { res.status(410).json({ ok: false, message: "Este álbum ya se borró" }); return null; }
  return a;
}

// POST /api/albums/public/:token/uploads  { count }  → links para subir (foto + miniatura)
export async function createUploads(req, res) {
  try {
    const a = await openAlbum(req, res);
    if (!a) return;
    const count = Math.min(Math.max(Number(req.body?.count) || 0, 0), 30);
    if (!count) return res.status(400).json({ ok: false, message: "Sin fotos" });
    const tot = await pool.query(
      `SELECT coalesce(sum(bytes),0)::bigint AS total,
              (SELECT count(*)::int FROM album_photos WHERE album_id = $1) AS here
       FROM album_photos`,
      [a.id],
    );
    if (Number(tot.rows[0].total) >= MAX_TOTAL_BYTES) {
      return res.status(507).json({ ok: false, message: "Por hoy ya no se pueden subir más fotos" });
    }
    if (tot.rows[0].here + count > MAX_PER_ALBUM) {
      return res.status(400).json({ ok: false, message: "Este álbum ya está lleno" });
    }
    const items = await Promise.all(Array.from({ length: count }, async () => {
      const id = crypto.randomUUID();
      const key = `albums/${a.id}/${id}.jpg`;
      const thumbKey = `albums/${a.id}/${id}_t.jpg`;
      return { key, thumbKey, put: await uploadUrl(key), thumbPut: await uploadUrl(thumbKey) };
    }));
    return res.json({ ok: true, items });
  } catch (err) {
    console.error("createUploads error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo preparar la subida" });
  }
}

// POST /api/albums/public/:token/photos  { photos: [{ key, thumbKey, width, height }], by }
export async function savePhotos(req, res) {
  try {
    const a = await openAlbum(req, res);
    if (!a) return;
    const list = Array.isArray(req.body?.photos) ? req.body.photos.slice(0, 30) : [];
    const by = clean(req.body?.by, 40) || null;
    const prefix = `albums/${a.id}/`;
    let saved = 0;
    for (const p of list) {
      const key = String(p.key || "");
      const thumbKey = String(p.thumbKey || "");
      if (!key.startsWith(prefix) || !thumbKey.startsWith(prefix) || !/^[\w/-]+\.jpg$/.test(key) || !/^[\w/-]+_t\.jpg$/.test(thumbKey)) continue;
      // Se verifica en R2 que de verdad se subió (y cuánto pesa).
      let bytes = 0;
      try { bytes = (await objectSize(key)) + (await objectSize(thumbKey)); } catch { continue; }
      if (bytes > MAX_PHOTO_BYTES + 2 * 1024 ** 2) { await removeObject(key).catch(() => {}); await removeObject(thumbKey).catch(() => {}); continue; }
      await pool.query(
        `INSERT INTO album_photos (album_id, key, thumb_key, width, height, bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (key) DO NOTHING`,
        [a.id, key, thumbKey, Number(p.width) || null, Number(p.height) || null, bytes, by],
      );
      saved++;
    }
    return res.json({ ok: true, saved });
  } catch (err) {
    console.error("savePhotos error:", err);
    return res.status(500).json({ ok: false, message: "No se pudieron guardar las fotos" });
  }
}

// DELETE /api/albums/public/:token/photos/:id  { by }
export async function deletePhoto(req, res) {
  try {
    const a = await openAlbum(req, res);
    if (!a) return;
    const r = await pool.query(
      `UPDATE album_photos SET deleted_at = now(), deleted_by = $3
       WHERE id = $1 AND album_id = $2 AND deleted_at IS NULL RETURNING id`,
      [req.params.id, a.id, clean(req.body?.by, 40) || null],
    );
    if (!r.rowCount) return res.status(404).json({ ok: false, message: "Esa foto ya no está" });
    return res.json({ ok: true });
  } catch (err) {
    console.error("deletePhoto error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo borrar" });
  }
}

// ─── Limpieza (job diario) ────────────────────────────────────────────────────
export async function purgeExpiredAlbums() {
  if (!r2Ready()) return 0;
  await pool.query(`DELETE FROM device_uploads WHERE created_at < now() - interval '5 days'`);
  const exp = await pool.query(`SELECT id FROM tour_albums WHERE expires_at <= now()`);
  for (const { id } of exp.rows) {
    const ph = await pool.query(`SELECT key, thumb_key FROM album_photos WHERE album_id = $1`, [id]);
    for (const p of ph.rows) {
      await removeObject(p.key).catch(() => {});
      await removeObject(p.thumb_key).catch(() => {});
    }
    await pool.query(`DELETE FROM tour_albums WHERE id = $1`, [id]);
  }
  if (exp.rowCount) console.log(`[fotos] ${exp.rowCount} álbum(es) vencido(s) borrado(s)`);
  return exp.rowCount;
}
