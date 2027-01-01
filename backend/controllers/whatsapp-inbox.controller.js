// WhatsApp en la bandeja de Mensajes (/asistencia/mensajes), junto a los correos.
//  - Entrada: YCloud llama a POST /api/whatsapp/webhook con cada mensaje que
//    un cliente manda al WhatsApp del negocio (whatsapp.inbound_message.received)
//    y con lo que se contesta desde la app WhatsApp Business del teléfono
//    (whatsapp.smb.message.echoes, coexistencia).
//  - Salida: lo que se contesta desde la app sale por la API de YCloud.
// Las conversaciones son las mismas tablas del correo (mail_threads /
// mail_messages) con channel = 'whatsapp'; contact_email guarda el teléfono
// (+506…). Un WhatsApp nunca se junta con una conversación de correo.
import crypto from "node:crypto";
import { pool } from "../db.js";
import { pushToMailUsers } from "../utils/push.js";
import { r2Ready, putObject, removeObject, viewUrl } from "../utils/r2.js";

const env = (k) => process.env[k]?.trim() || "";
const snippet = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 140);
const digits = (p) => String(p || "").replace(/\D/g, "");
export const toE164 = (p) => (digits(p) ? `+${digits(p)}` : "");

export function whatsappInboxReady() {
  return Boolean(env("WHATSAPP_API_KEY") && env("WHATSAPP_FROM"));
}

// Firma de YCloud: "YCloud-Signature: t=…,s=…" = HMAC-SHA256(secreto, t + "." + cuerpo crudo).
function validSignature(raw, header) {
  const secret = env("WHATSAPP_WEBHOOK_SECRET");
  if (!secret) return false;
  const parts = Object.fromEntries(String(header || "").split(",").map((x) => x.trim().split("=")));
  const t = Number(parts.t), s = String(parts.s || "");
  if (!t || !/^[0-9a-f]{64}$/i.test(s) || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const want = crypto.createHmac("sha256", secret).update(`${t}.`).update(raw).digest();
  return crypto.timingSafeEqual(want, Buffer.from(s, "hex"));
}

// Reserva más cercana (próximas primero) con ese teléfono: el de la web
// (customers.phone) o el de la reserva manual/OTA (bookings.manual_phone).
export async function findBookingByPhone(phone) {
  const d = digits(phone);
  if (d.length < 8) return null;
  const q = await pool.query(
    `WITH cand AS (
       SELECT b.id, b.status, b.tour_date,
              regexp_replace(coalesce(CASE WHEN b.source = 'web' THEN pc.phone ELSE b.manual_phone END, ''), '\\D', '', 'g') AS p
       FROM bookings b
       LEFT JOIN LATERAL (
         SELECT c.phone FROM payments p JOIN customers c ON c.id = p.customer_id
         WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1
       ) pc ON true
       WHERE b.tour_date > (now() AT TIME ZONE 'America/Costa_Rica')::date - 120
     )
     SELECT id FROM cand
     -- Igual, o el guardado sin código de país (mínimo 8 dígitos al final).
     WHERE length(p) >= 8 AND (p = $1 OR $1 LIKE '%' || p)
     ORDER BY (status = 'cancelled'),
              (tour_date < (now() AT TIME ZONE 'America/Costa_Rica')::date),
              abs(tour_date - (now() AT TIME ZONE 'America/Costa_Rica')::date)
     LIMIT 1`,
    [d],
  );
  return q.rows[0]?.id || null;
}

// Aviso al celular: quién, de qué reserva (si tiene) y qué dijo.
//   Rachel Richardson 🟢
//   Cabalgata · vie 2 ene 8:00 am · 2 personas (GetYourGuide)
//   We would like to reschedule…
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const FUENTE = { web: "web", gyg: "GetYourGuide", viator: "Viator", manual: "manual" };
export async function bookingLine(threadId) {
  const q = await pool.query(
    `SELECT tr.name, b.tour_date, to_char(b.start_time,'HH24:MI') AS hm, b.adults + b.children AS pax, b.source, b.status
     FROM mail_threads t JOIN bookings b ON b.id = t.booking_id JOIN tours tr ON tr.id = b.tour_id
     WHERE t.id = $1`, [threadId]);
  const b = q.rows[0];
  if (!b) return null;
  const d = new Date(b.tour_date);
  const [h, m] = b.hm.split(":").map(Number);
  const tour = /horse|caball|cabalg/i.test(b.name) ? "Cabalgata" : /night|noct/i.test(b.name) ? "Caminata nocturna" : b.name;
  const hora = `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  return `${tour} · ${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]} ${hora} · ${b.pax} persona${b.pax === 1 ? "" : "s"}`
    + (FUENTE[b.source] ? ` (${FUENTE[b.source]})` : "") + (b.status === "cancelled" ? " · CANCELADA" : "");
}

export async function notifyMail({ threadId, channel, name, contact, text }) {
  const line = await bookingLine(threadId).catch(() => null);
  const msg = String(text || "").replace(/\s+/g, " ").trim();
  // Nombre primero y luego el canal: 🟢 (se parece a WhatsApp) o ✉️ (correo).
  pushToMailUsers({
    title: `${name || contact} ${channel === "whatsapp" ? "🟢" : "✉️"}`,
    body: [line, msg.length > 120 ? msg.slice(0, 119) + "…" : msg].filter(Boolean).join("\n") || "Mensaje nuevo",
    url: `/asistencia/mensajes?c=${threadId}`,
    tag: `mail-${threadId}`,
  });
}

// Texto que se guarda de un mensaje (los adjuntos van como una línea con su ícono).
const MEDIA = { image: "📷 Foto", video: "🎥 Video", audio: "🎤 Audio", document: "📄 Documento", sticker: "Sticker", location: "📍 Ubicación", contacts: "👤 Contacto" };
function bodyOf(m) {
  if (m.type === "text") return String(m.text?.body || "");
  if (m.type === "button") return String(m.button?.text || "");
  if (m.type === "interactive") return String(m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || "");
  if (m.type === "template") return "Plantilla enviada";
  const label = MEDIA[m.type];
  if (!label) return "";
  const media = m[m.type] || {};
  const extra = media.caption || media.filename || (m.type === "location" ? [m.location?.name, m.location?.address].filter(Boolean).join(", ") : "");
  return extra ? `${label}\n${extra}` : label;
}

// ─── Fotos, audios, videos y documentos ──────────────────────────────────────
// Se bajan de YCloud (link con X-API-Key) y se guardan en R2 (wa/…). En el chat
// se ven con links firmados. Se borran a los 30 días (R2 gratis: 10 GB).
const KINDS = ["image", "audio", "video", "document", "sticker"];
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "audio/ogg": "ogg", "audio/mpeg": "mp3",
  "audio/mp4": "m4a", "audio/aac": "aac", "audio/amr": "amr", "video/mp4": "mp4", "video/3gpp": "3gp", "application/pdf": "pdf" };
const MAX_MEDIA = 16 * 1024 * 1024;

async function saveIncomingMedia(m, threadId) {
  if (!KINDS.includes(m.type) || !r2Ready()) return null;
  const info = m[m.type] || {};
  if (!info.link) return null;
  try {
    const r = await fetch(info.link, { headers: { "X-API-Key": env("WHATSAPP_API_KEY") } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > MAX_MEDIA) throw new Error(`tamaño ${buf.length}`);
    const mime = String(info.mime_type || r.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
    const key = `wa/${threadId}/${crypto.randomUUID()}.${EXT[mime] || "bin"}`;
    await putObject(key, buf, mime);
    return [{ kind: m.type === "sticker" ? "image" : m.type, key, mime, name: info.filename || null }];
  } catch (err) {
    console.error("[whatsapp] no se pudo bajar el adjunto:", err.message);
    return null;
  }
}

// Links firmados para el chat (6 h).
export async function signMedia(list) {
  if (!Array.isArray(list) || !list.length) return [];
  return Promise.all(list.map(async (x) => ({ kind: x.kind, mime: x.mime, name: x.name || null, url: await viewUrl(x.key) })));
}

let lastCleanup = 0;
async function cleanupOldMedia() {
  if (Date.now() - lastCleanup < 12 * 3600 * 1000 || !r2Ready()) return;
  lastCleanup = Date.now();
  const q = await pool.query(
    `SELECT id, media FROM mail_messages WHERE media IS NOT NULL AND sent_at < now() - interval '30 days' LIMIT 500`);
  for (const r of q.rows) {
    for (const x of r.media || []) await removeObject(x.key).catch(() => {});
    await pool.query(`UPDATE mail_messages SET media = NULL WHERE id = $1`, [r.id]);
  }
  if (q.rowCount) console.log(`[whatsapp] ${q.rowCount} adjunto(s) de más de 30 días borrados`);
}

async function threadFor(phone, { name, create, at }) {
  const ex = await pool.query(
    `SELECT id FROM mail_threads WHERE channel = 'whatsapp' AND contact_email = $1 ORDER BY last_at DESC LIMIT 1`,
    [phone],
  );
  if (ex.rowCount) return ex.rows[0].id;
  if (!create) return null;
  const bookingId = await findBookingByPhone(phone);
  const r = await pool.query(
    `INSERT INTO mail_threads (channel, subject, contact_email, contact_name, booking_id, last_at)
     VALUES ('whatsapp', 'WhatsApp', $1, $2, $3, $4) RETURNING id`,
    [phone, name || null, bookingId, at || new Date()],
  );
  return r.rows[0].id;
}

async function store({ threadId, wamid, direction, from, to, name, body, sentAt, sentBy = null, media = null, preview = null }) {
  const ins = await pool.query(
    `INSERT INTO mail_messages (thread_id, rfc_id, direction, from_email, from_name, to_email, subject, body, sent_at, sent_by, media)
     VALUES ($1, $2, $3, $4, $5, $6, 'WhatsApp', $7, $8, $9, $10)
     ON CONFLICT DO NOTHING RETURNING id`,
    [threadId, wamid, direction, from, name || null, to, body, sentAt, sentBy, media ? JSON.stringify(media) : null],
  );
  if (!ins.rowCount) return false;
  await pool.query(
    `UPDATE mail_threads SET
       last_at = GREATEST(last_at, $2),
       last_snippet = CASE WHEN $2 >= last_at THEN $3 ELSE last_snippet END,
       last_direction = CASE WHEN $2 >= last_at THEN $4 ELSE last_direction END,
       unread = CASE WHEN $2 >= last_at THEN (CASE WHEN $4 = 'in' THEN 1 ELSE 0 END) ELSE unread END,
       contact_name = COALESCE(contact_name, $5)
     WHERE id = $1`,
    [threadId, sentAt, snippet(body) || preview, direction, direction === "in" ? name || null : null],
  );
  return true;
}

// Ya está guardado (YCloud reintenta): no se vuelve a bajar el adjunto.
const known = async (wamid) => (await pool.query(`SELECT 1 FROM mail_messages WHERE rfc_id = $1`, [wamid])).rowCount > 0;

// Texto + adjunto. Si el adjunto se guardó, el texto es solo su pie de foto.
async function contentOf(m, threadId) {
  const media = await saveIncomingMedia(m, threadId);
  const info = m[m.type] || {};
  const body = media ? String(info.caption || (m.type === "document" ? info.filename || "" : "")) : bodyOf(m);
  return { body, media, preview: MEDIA[m.type] || null };
}

// POST /api/whatsapp/webhook   (cuerpo crudo: la firma va sobre los bytes exactos)
// Una reacción (👍 ❤️ …) va sobre el mensaje al que reaccionaron, no como mensaje aparte.
// side: "in" = el cliente, "out" = el teléfono. Emoji vacío = la quitó.
async function react(m, side) {
  const r = m.reaction || {};
  const target = r.messageId || r.message_id || r.wamid;
  if (!target) return;
  const emoji = String(r.emoji || "").trim();
  await pool.query(
    `UPDATE mail_messages SET reactions = NULLIF(
       CASE WHEN $3::text = '' THEN coalesce(reactions, '{}'::jsonb) - $2::text
            ELSE coalesce(reactions, '{}'::jsonb) || jsonb_build_object($2::text, $3::text) END, '{}'::jsonb)
     WHERE rfc_id = $1`,
    [String(target), side, emoji],
  );
}

export async function whatsappWebhook(req, res) {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
  if (!validSignature(raw, req.get("ycloud-signature"))) return res.status(401).send("firma inválida");
  let evt;
  try { evt = JSON.parse(raw.toString("utf8")); } catch { return res.status(400).send("json"); }
  try {
    const own = toE164(env("WHATSAPP_FROM"));
    if (evt.type === "whatsapp.inbound_message.received") {
      const m = evt.whatsappInboundMessage || {};
      if (m.groupId) return res.send("ok"); // grupos: no son clientes
      if (m.type === "reaction") { await react(m, "in"); return res.send("ok"); }
      const phone = toE164(m.from);
      const wamid = m.wamid || `yc:${m.id}`;
      if (!phone || !bodyOf(m) || (await known(wamid))) return res.send("ok");
      const name = m.customerProfile?.name || null;
      const sentAt = m.sendTime && !Number.isNaN(Date.parse(m.sendTime)) ? new Date(m.sendTime) : new Date();
      const threadId = await threadFor(phone, { name, create: true, at: sentAt });
      const c = await contentOf(m, threadId);
      const added = await store({ threadId, wamid, direction: "in", from: phone, to: own, name, sentAt, ...c });
      if (added && Date.now() - sentAt.getTime() < 6 * 3600 * 1000) {
        notifyMail({ threadId, channel: "whatsapp", name, contact: phone, text: c.body || c.preview || "Mensaje nuevo" });
      }
    } else if (evt.type === "whatsapp.smb.message.echoes") {
      // Contestado desde la app WhatsApp Business del teléfono.
      const m = evt.whatsappMessage || {};
      if (m.type === "reaction") { await react(m, "out"); return res.send("ok"); }
      const phone = toE164(m.to);
      const wamid = m.wamid || `yc:${m.id}`;
      if (!phone || !bodyOf(m) || (await known(wamid))) return res.send("ok");
      const sentAt = new Date(m.sendTime || m.createTime || Date.now());
      const threadId = await threadFor(phone, { name: null, create: true, at: sentAt });
      const c = await contentOf(m, threadId);
      await store({ threadId, wamid, direction: "out", from: own, to: phone, sentAt, sentBy: "Teléfono", ...c });
    }
    cleanupOldMedia().catch((e) => console.error("[whatsapp] limpieza:", e.message));
    return res.send("ok");
  } catch (err) {
    console.error("whatsappWebhook error:", err);
    return res.status(503).send("reintentar"); // YCloud reintenta
  }
}

// Manda por WhatsApp desde la app: texto, fotos (6 máx.) y/o una nota de voz.
// Cada cosa es un mensaje aparte (así lo muestra WhatsApp); todo se guarda en la conversación.
async function ycloudSend(payload) {
  const r = await fetch("https://api.ycloud.com/v2/whatsapp/messages/sendDirectly", {
    method: "POST",
    headers: { "X-API-Key": env("WHATSAPP_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.status === "failed") {
    console.error("[whatsapp] envío:", r.status, data?.error?.message || data?.errorMessage || "");
    throw Object.assign(new Error("WhatsApp no aceptó el mensaje"), { status: 502 });
  }
  return data.wamid || `yc:${data.id}`;
}

const AUDIO_RE = /^data:(audio\/(?:mp4|aac|mpeg|ogg|x-m4a))(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/;
export function parseAudio(raw) {
  if (!raw) return null;
  const m = AUDIO_RE.exec(String(raw));
  if (!m) throw Object.assign(new Error("Este formato de audio no lo acepta WhatsApp"), { status: 400 });
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_MEDIA) throw Object.assign(new Error("El audio es muy largo"), { status: 400 });
  return { mime: m[1] === "audio/x-m4a" ? "audio/mp4" : m[1], buf };
}

export async function sendWhatsappReply(t, body, sentBy, { images = [], audio = null } = {}) {
  if (!whatsappInboxReady()) throw Object.assign(new Error("WhatsApp no está configurado"), { status: 503 });
  if ((images.length || audio) && !r2Ready()) throw Object.assign(new Error("No hay dónde guardar los adjuntos"), { status: 503 });
  // Fuera de las 24 h desde el último mensaje del cliente, WhatsApp solo deja mandar plantillas.
  const last = await pool.query(
    `SELECT max(sent_at) AS at FROM mail_messages WHERE thread_id = $1 AND direction = 'in'`, [t.id]);
  const at = last.rows[0]?.at;
  if (!at || Date.now() - new Date(at).getTime() > 24 * 3600 * 1000) {
    throw Object.assign(new Error("Pasaron más de 24 h desde su último mensaje: WhatsApp no deja escribirle desde aquí. Escríbele desde el teléfono."), { status: 409 });
  }
  const own = toE164(env("WHATSAPP_FROM"));
  const base = { from: own, to: t.contact_email };
  const put = async (buf, mime, ext) => {
    const key = `wa/${t.id}/${crypto.randomUUID()}.${ext}`;
    await putObject(key, buf, mime);
    return { key, link: await viewUrl(key) };
  };

  // Fotos: la primera lleva el texto como pie de foto (si hay una sola).
  const caption = images.length === 1 && body ? body : "";
  if (body && !caption) {
    const wamid = await ycloudSend({ ...base, type: "text", text: { body } });
    await store({ threadId: t.id, wamid, direction: "out", from: own, to: t.contact_email, body, sentAt: new Date(), sentBy });
  }
  for (const img of images) {
    const { content, contentType } = img.attachment;
    const f = await put(content, contentType, contentType === "image/png" ? "png" : "jpg");
    const wamid = await ycloudSend({ ...base, type: "image", image: { link: f.link, ...(caption ? { caption } : {}) } });
    await store({ threadId: t.id, wamid, direction: "out", from: own, to: t.contact_email, body: caption, sentAt: new Date(), sentBy,
      media: [{ kind: "image", key: f.key, mime: contentType }], preview: MEDIA.image });
  }
  if (audio) {
    const f = await put(audio.buf, audio.mime, EXT[audio.mime] || "m4a");
    const wamid = await ycloudSend({ ...base, type: "audio", audio: { link: f.link } });
    await store({ threadId: t.id, wamid, direction: "out", from: own, to: t.contact_email, body: "", sentAt: new Date(), sentBy,
      media: [{ kind: "audio", key: f.key, mime: audio.mime }], preview: MEDIA.audio });
  }
}
