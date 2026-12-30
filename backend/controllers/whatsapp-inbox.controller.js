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

// Texto que se guarda de un mensaje (los adjuntos van como una línea con su ícono).
const MEDIA = { image: "📷 Foto", video: "🎥 Video", audio: "🎤 Audio", document: "📄 Documento", sticker: "Sticker", location: "📍 Ubicación", contacts: "👤 Contacto" };
function bodyOf(m) {
  if (m.type === "text") return String(m.text?.body || "");
  if (m.type === "button") return String(m.button?.text || "");
  if (m.type === "interactive") return String(m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || "");
  if (m.type === "reaction") return m.reaction?.emoji ? `Reaccionó ${m.reaction.emoji}` : "";
  if (m.type === "template") return "Plantilla enviada";
  const label = MEDIA[m.type];
  if (!label) return "";
  const media = m[m.type] || {};
  const extra = media.caption || media.filename || (m.type === "location" ? [m.location?.name, m.location?.address].filter(Boolean).join(", ") : "");
  return extra ? `${label}\n${extra}` : label;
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

async function store({ threadId, wamid, direction, from, to, name, body, sentAt, sentBy = null }) {
  const ins = await pool.query(
    `INSERT INTO mail_messages (thread_id, rfc_id, direction, from_email, from_name, to_email, subject, body, sent_at, sent_by)
     VALUES ($1, $2, $3, $4, $5, $6, 'WhatsApp', $7, $8, $9)
     ON CONFLICT DO NOTHING RETURNING id`,
    [threadId, wamid, direction, from, name || null, to, body, sentAt, sentBy],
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
    [threadId, sentAt, snippet(body), direction, direction === "in" ? name || null : null],
  );
  return true;
}

// POST /api/whatsapp/webhook   (cuerpo crudo: la firma va sobre los bytes exactos)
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
      const phone = toE164(m.from);
      const body = bodyOf(m);
      if (!phone || !body) return res.send("ok");
      const name = m.customerProfile?.name || null;
      const sentAt = m.sendTime && !Number.isNaN(Date.parse(m.sendTime)) ? new Date(m.sendTime) : new Date();
      const threadId = await threadFor(phone, { name, create: true, at: sentAt });
      const added = await store({ threadId, wamid: m.wamid || `yc:${m.id}`, direction: "in", from: phone, to: own, name, body, sentAt });
      if (added && Date.now() - sentAt.getTime() < 6 * 3600 * 1000) {
        pushToMailUsers({
          title: `💬 ${name || phone}`,
          body: snippet(body) || "Mensaje nuevo",
          url: `/asistencia/mensajes?c=${threadId}`,
          tag: `mail-${threadId}`,
        });
      }
    } else if (evt.type === "whatsapp.smb.message.echoes") {
      // Contestado desde la app WhatsApp Business del teléfono.
      const m = evt.whatsappMessage || {};
      const phone = toE164(m.to);
      const body = bodyOf(m);
      if (!phone || !body) return res.send("ok");
      const sentAt = new Date(m.sendTime || m.createTime || Date.now());
      const threadId = await threadFor(phone, { name: null, create: true, at: sentAt });
      await store({ threadId, wamid: m.wamid || `yc:${m.id}`, direction: "out", from: own, to: phone, body, sentAt, sentBy: "Teléfono" });
    }
    return res.send("ok");
  } catch (err) {
    console.error("whatsappWebhook error:", err);
    return res.status(503).send("reintentar"); // YCloud reintenta
  }
}

// Envía un texto por WhatsApp desde la app y lo guarda en la conversación.
export async function sendWhatsappReply(t, body, sentBy) {
  if (!whatsappInboxReady()) throw Object.assign(new Error("WhatsApp no está configurado"), { status: 503 });
  // Fuera de las 24 h desde el último mensaje del cliente, WhatsApp solo deja mandar plantillas.
  const last = await pool.query(
    `SELECT max(sent_at) AS at FROM mail_messages WHERE thread_id = $1 AND direction = 'in'`, [t.id]);
  const at = last.rows[0]?.at;
  if (!at || Date.now() - new Date(at).getTime() > 24 * 3600 * 1000) {
    throw Object.assign(new Error("Pasaron más de 24 h desde su último mensaje: WhatsApp no deja escribirle desde aquí. Escríbele desde el teléfono."), { status: 409 });
  }
  const own = toE164(env("WHATSAPP_FROM"));
  const r = await fetch("https://api.ycloud.com/v2/whatsapp/messages/sendDirectly", {
    method: "POST",
    headers: { "X-API-Key": env("WHATSAPP_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ from: own, to: t.contact_email, type: "text", text: { body } }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.status === "failed") {
    console.error("sendWhatsappReply:", r.status, data?.error?.message || data?.errorMessage || "");
    throw Object.assign(new Error("WhatsApp no aceptó el mensaje"), { status: 502 });
  }
  await store({ threadId: t.id, wamid: data.wamid || `yc:${data.id}`, direction: "out", from: own, to: t.contact_email, body, sentAt: new Date(), sentBy });
}
