// Bandeja de mensajes: conversaciones por correo con los clientes.
//  - Entrada: el Apps Script de Gmail manda los correos nuevos (recibidos y
//    enviados) a POST /api/mail/inbound. Una conversación por reserva (por el
//    código BR-/GYG del correo) o, si no hay código, por correo del cliente.
//  - Salida: se responde desde la app con el Gmail del negocio (nodemailer),
//    en el mismo hilo (In-Reply-To / References).
// Cada conversación se une a una reserva por el correo del cliente: el de la
// web (customers.email), el propio (bookings.manual_email) o el de relevo de
// Viator/GYG (bookings.ota_email).
import { pool } from "../db.js";
import { aiReady, prepareReply, readMessage } from "../utils/ai.js";
import { transporter } from "./email.controller.js";
import { parseOtaEmail } from "../ota/ota-parser.js";
import { pushToMailUsers } from "../utils/push.js";
import { computeBalanceDue } from "../utils/balance.js";
import { findBookingByPhone, sendWhatsappReply, parseAudio, signMedia, notifyMail } from "./whatsapp-inbox.controller.js";

const OWN = () => String(process.env.EMAIL_USER || "").toLowerCase();

// "Nombre <correo@x.com>" → { name, email }
export function parseAddress(raw = "") {
  const s = String(raw).trim();
  const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  if (m) return { name: m[1].trim() || null, email: m[2].trim().toLowerCase() };
  const e = s.match(/[^\s<>,;"]+@[^\s<>,;"]+/);
  return { name: null, email: e ? e[0].toLowerCase() : "" };
}

// Correos automáticos que no son de una persona.
const AUTOMATED = /(no-?reply|do-?not-?reply|mailer-daemon|postmaster|notifications?@|newsletter|bounce|@t1\.viator\.com|notification\.getyourguide\.com|finance@viator|chargebacks@viator|customer\.care@viator|@mkt\.|news@|accounts\.google\.com|@google\.com|paypal|facebookmail|instagram|render\.com|github\.com|neon\.tech)/i;

// Quita la parte citada de una respuesta ("El ... escribió:", "On ... wrote:", "> ...").
export function stripQuoted(text = "") {
  const lines = String(text).replace(/\r\n/g, "\n").split("\n");
  const out = [];
  for (const line of lines) {
    if (/^\s*(On|El|Le|Am)\b.{0,200}(wrote|escribió|a écrit|schrieb)\s*:?\s*$/i.test(line)) break;
    if (/^-{2,}\s*(Original Message|Mensaje original)/i.test(line)) break;
    // Gmail a veces parte "On ... <correo>\nwrote:" en dos líneas.
    if (/(wrote|escribió|a écrit|schrieb)\s*:\s*$/i.test(line) && /^\s*(On|El|Le|Am)\b/i.test(out[out.length - 1] || "")) { out.pop(); break; }
    if (/^_{5,}\s*$/.test(line)) break;
    if (/^\s*From:\s.+/i.test(line) && out.length > 2) break;
    if (/^\s*>/.test(line)) continue;
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const snippet = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 140);

// Reserva más cercana (próximas primero) para un correo.
export async function findBookingFor(email) {
  if (!email) return null;
  const q = await pool.query(
    `SELECT b.id
     FROM bookings b
     LEFT JOIN LATERAL (
       SELECT c.email FROM payments p JOIN customers c ON c.id = p.customer_id
       WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1
     ) pc ON true
     WHERE lower(b.ota_email) = $1 OR lower(b.manual_email) = $1 OR lower(pc.email) = $1
     ORDER BY (b.status = 'cancelled'),
              (b.tour_date < (now() AT TIME ZONE 'America/Costa_Rica')::date),
              abs(b.tour_date - (now() AT TIME ZONE 'America/Costa_Rica')::date)
     LIMIT 1`,
    [email.toLowerCase()],
  );
  return q.rows[0]?.id || null;
}

// ─── Unir chats sin reserva cuando la reserva llega después ─────────────────
// Ej.: alguien pregunta por correo y luego reserva (web o GetYourGuide/Viator).
// Se busca la reserva por el correo o, si no, por el nombre exacto (una sola
// coincidencia, reservada después del primer mensaje). Si esa reserva ya tiene
// su propio chat, se juntan en uno.
async function bookingByName(name, since) {
  const n = String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (n.split(" ").length < 2) return null; // con solo un nombre es muy fácil equivocarse
  const q = await pool.query(
    `SELECT b.id FROM bookings b
     LEFT JOIN LATERAL (
       SELECT c.name FROM payments p JOIN customers c ON c.id = p.customer_id
       WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1
     ) pc ON true
     WHERE b.status = 'paid' AND b.created_at >= $2::timestamptz - interval '1 day'
       AND lower(regexp_replace(trim(CASE WHEN b.source = 'web' THEN pc.name ELSE b.manual_name END), '\s+', ' ', 'g')) = $1
     LIMIT 2`,
    [n, since],
  );
  return q.rowCount === 1 ? q.rows[0].id : null;
}

async function mergeThreads(fromId, intoId) {
  await pool.query(`UPDATE mail_messages SET thread_id = $2 WHERE thread_id = $1`, [fromId, intoId]);
  await pool.query(`UPDATE mail_gmail_threads SET thread_id = $2 WHERE thread_id = $1`, [fromId, intoId]);
  await pool.query(
    `UPDATE mail_threads t SET
       flagged = t.flagged OR f.flagged,
       unread = GREATEST(t.unread, f.unread),
       created_at = LEAST(t.created_at, f.created_at)
     FROM mail_threads f WHERE t.id = $2 AND f.id = $1`,
    [fromId, intoId],
  );
  // Último mensaje (sin contar automáticos) de la conversación unida.
  await pool.query(
    `UPDATE mail_threads t SET last_at = l.sent_at, last_direction = l.direction,
       last_snippet = left(regexp_replace(coalesce(l.body, ''), '\s+', ' ', 'g'), 160)
     FROM (SELECT sent_at, direction, body FROM mail_messages
           WHERE thread_id = $1 AND auto IS NULL ORDER BY sent_at DESC LIMIT 1) l
     WHERE t.id = $1`,
    [intoId],
  );
  await pool.query(`DELETE FROM mail_threads WHERE id = $1`, [fromId]);
}

let lastLinkRun = 0;
export async function linkOrphanThreads({ force = false } = {}) {
  if (!force && Date.now() - lastLinkRun < 60 * 1000) return 0;
  lastLinkRun = Date.now();
  const r = await pool.query(
    `SELECT id, channel, contact_email, contact_name,
            coalesce((SELECT min(sent_at) FROM mail_messages m WHERE m.thread_id = mail_threads.id), created_at) AS created_at
     FROM mail_threads
     WHERE booking_id IS NULL AND last_at > now() - interval '45 days' LIMIT 50`,
  );
  let linked = 0;
  for (const t of r.rows) {
    const wa = t.channel === "whatsapp";
    const bookingId = wa
      ? await findBookingByPhone(t.contact_email)
      : (await findBookingFor(t.contact_email)) || (await bookingByName(t.contact_name, t.created_at));
    if (!bookingId) continue;
    // Solo se juntan conversaciones del mismo canal (un WhatsApp no cae en un correo).
    const other = await pool.query(`SELECT id FROM mail_threads WHERE booking_id = $1 AND id <> $2 AND channel = $3 ORDER BY last_at DESC LIMIT 1`, [bookingId, t.id, t.channel]);
    if (other.rowCount) await mergeThreads(t.id, other.rows[0].id);
    else await pool.query(`UPDATE mail_threads SET booking_id = $2 WHERE id = $1`, [t.id, bookingId]);
    linked++;
  }
  if (linked) console.log(`[mensajes] ${linked} chat(s) sin reserva unido(s) a su reserva`);
  return linked;
}

// Contacto de una reserva (nombre, correo, teléfono), sea web, manual u OTA.
async function bookingContact(bookingId) {
  const q = await pool.query(
    `SELECT b.id, b.tour_id, b.source, b.external_ref, b.ota_email, b.manual_email,
            to_char(b.tour_date,'YYYY-MM-DD') AS date, to_char(b.start_time,'HH24:MI') AS time,
            b.adults + b.children AS pax, b.status, t.name AS tour_name,
            CASE WHEN b.source = 'web' THEN pc.name ELSE b.manual_name END AS name,
            CASE WHEN b.source = 'web' THEN pc.phone ELSE b.manual_phone END AS phone,
            CASE WHEN b.source = 'web' THEN pc.email ELSE COALESCE(NULLIF(b.manual_email,''), b.ota_email) END AS email,
            pc.customer_id
     FROM bookings b
     JOIN tours t ON t.id = b.tour_id
     LEFT JOIN LATERAL (
       SELECT c.id AS customer_id, c.name, c.phone, c.email FROM payments p JOIN customers c ON c.id = p.customer_id
       WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1
     ) pc ON true
     WHERE b.id = $1`,
    [bookingId],
  );
  return q.rows[0] || null;
}

function mapBooking(r) {
  if (!r) return null;
  return {
    id: r.id, tourId: r.tour_id, source: r.source, externalRef: r.external_ref, date: r.date, time: r.time,
    pax: Number(r.pax), cancelled: r.status === "cancelled", tourName: r.tour_name,
    name: r.name || null, phone: r.phone || null, email: r.email || null,
    // Viator/GYG: el correo es de relevo (llega como mensaje en su app).
    relay: !!r.email && r.source !== "web" && !r.manual_email && r.email === r.ota_email,
  };
}

async function threadSummary(id) {
  const q = await pool.query(`SELECT * FROM mail_threads WHERE id = $1`, [id]);
  return q.rows[0] || null;
}

// ─── Entrada desde Gmail ──────────────────────────────────────────────────────
// Código de reserva en el asunto o el texto (Viator BR-…, GetYourGuide GYG…).
export function refFrom(...texts) {
  for (const t of texts) {
    const m = String(t || "").match(/\b(BR-\d{6,}|GYG[A-Z0-9]{8,12})\b/);
    if (m) return m[1];
  }
  return null;
}

// Deja solo lo que escribió la persona (sin plantillas de Viator/GYG ni citas).
export function cleanBody(raw = "") {
  let t = String(raw).replace(/\r\n/g, "\n").replace(/<br\s*\/?>/gi, "\n");
  // Viator: "##^- Please type your reply above this line -^## … X wrote: <msg> -----"
  const v = t.match(/\bwrote:\s*\n([\s\S]*?)\n-{5,}/);
  if (/Please type your reply above this line/i.test(t) && v) return v[1].trim();
  // GYG (plantilla completa): el mensaje va entre el idioma y "Responder en el chat".
  const g = t.match(/(?:Idioma|Language)\s*\n+\s*\S[^\n]*\n([\s\S]*?)\n\s*(?:Responder en el chat|Reply in (?:the )?chat|Reply in chat)/i);
  if (g && /GetYourGuide/i.test(t)) return stripQuoted(g[1]);
  return stripQuoted(t);
}

// "Yifen Sun via GetYourGuide" → "Yifen Sun"; Viator manda "Viator" como nombre.
function personName(display, subject, body) {
  let n = String(display || "").replace(/\s+via\s+(GetYourGuide|Viator|Tripadvisor)\s*$/i, "").trim();
  if (!n || /^(viator|tripadvisor|getyourguide)$/i.test(n)) {
    const m = String(subject || "").match(/Conversation with (.+?) about/i) || String(body || "").match(/\n\s*([^\n]{2,60}?) wrote:/);
    n = m ? m[1].trim() : "";
  }
  return n || null;
}

async function bookingIdByRef(ref) {
  if (!ref) return null;
  const q = await pool.query(`SELECT id FROM bookings WHERE upper(external_ref) = upper($1) LIMIT 1`, [ref]);
  return q.rows[0]?.id || null;
}

async function linkGmail(gThread, threadId) {
  if (!gThread) return;
  await pool.query(
    `INSERT INTO mail_gmail_threads (gmail_thread_id, thread_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [gThread, threadId],
  );
}

// POST /api/mail/inbound  header x-ota-token
// body: { messages: [{ gmailThreadId, rfcId, from, replyTo, to, subject, date, body, attachments, bulk }] }
export async function mailInbound(req, res) {
  const token = req.headers["x-ota-token"];
  if (!process.env.OTA_INGEST_TOKEN || token !== process.env.OTA_INGEST_TOKEN) {
    return res.status(401).json({ ok: false, message: "Token inválido" });
  }
  const list = Array.isArray(req.body?.messages) ? req.body.messages.slice(0, 200) : [];
  const own = OWN();
  const result = { added: 0, skipped: 0, duplicate: 0 };
  // Primero lo recibido (abre las conversaciones) y luego lo enviado, cada uno
  // de lo más viejo a lo más nuevo: así lo que se envió en el mismo hilo de
  // Gmail siempre cae en su conversación, sin importar el orden de llegada.
  const isOut = (m) => !!own && parseAddress(m.from).email === own;
  list.sort((a, b) => isOut(a) - isOut(b) || new Date(a.date) - new Date(b.date));

  for (const m of list) {
    try {
      const from = parseAddress(m.from);
      const replyTo = parseAddress(m.replyTo || "");
      const to = parseAddress(String(m.to || "").split(",")[0]);
      const out = !!own && from.email === own;
      // GYG escribe desde message@reply… y la dirección del cliente va en Reply-To.
      const contact = out ? to : (replyTo.email && replyTo.email !== own ? { ...replyTo, name: replyTo.name || from.name } : from);
      const rfcId = String(m.rfcId || "").trim() || null;
      const gmailId = String(m.gmailId || "").trim() || null;
      const gThread = String(m.gmailThreadId || "").trim() || null;
      const body = cleanBody(m.body || "").slice(0, 20000);
      const sentAt = m.date && !Number.isNaN(Date.parse(m.date)) ? new Date(m.date) : new Date();
      const ref = refFrom(m.subject, m.body);

      if (!contact.email || contact.email === own) { result.skipped++; continue; }

      // ¿Ya está? (p. ej. una respuesta enviada desde la app que vuelve de Gmail)
      if (rfcId || gmailId) {
        const ex = await pool.query(`SELECT id, thread_id FROM mail_messages WHERE rfc_id = $1 OR gmail_id = $2`, [rfcId, gmailId]);
        if (ex.rowCount) {
          await pool.query(`UPDATE mail_messages SET gmail_id = COALESCE(gmail_id, $2), rfc_id = COALESCE(rfc_id, $3) WHERE id = $1`, [ex.rows[0].id, gmailId, rfcId]).catch(() => {});
          await linkGmail(gThread, ex.rows[0].thread_id); result.duplicate++; continue;
        }
      }

      if (out) {
        // Enviado desde la app (mismo texto, minutos antes): ya está guardado.
        const recent = await pool.query(
          `SELECT m.id, m.thread_id FROM mail_messages m
           WHERE m.direction = 'out' AND lower(m.to_email) = $1
             AND m.sent_at BETWEEN $2::timestamptz - interval '30 minutes' AND $2::timestamptz + interval '30 minutes'
             AND left(regexp_replace(m.body, '\s+', ' ', 'g'), 60) = left(regexp_replace($3, '\s+', ' ', 'g'), 60)
           LIMIT 1`,
          [contact.email, sentAt, body],
        );
        if (recent.rowCount) {
          await pool.query(`UPDATE mail_messages SET rfc_id = COALESCE(rfc_id, $2), gmail_id = COALESCE(gmail_id, $3) WHERE id = $1`, [recent.rows[0].id, rfcId, gmailId]).catch(() => {});
          await linkGmail(gThread, recent.rows[0].thread_id);
          result.duplicate++; continue;
        }
      } else {
        // Recibido: solo personas (sin automáticos ni correos de reservas OTA).
        const isOta = parseOtaEmail({ from: m.from || "", subject: m.subject || "", body: m.body || "" });
        if (m.bulk || AUTOMATED.test(contact.email) || AUTOMATED.test(from.email) || isOta) { result.skipped++; continue; }
      }

      // Conversación: 1) por hilo de Gmail, 2) por reserva (código), 3) por correo.
      const bookingId = (await bookingIdByRef(ref)) || (out ? null : await findBookingFor(contact.email));
      let threadId = gThread
        ? (await pool.query(`SELECT thread_id FROM mail_gmail_threads WHERE gmail_thread_id = $1`, [gThread])).rows[0]?.thread_id
        : null;
      if (!threadId && bookingId) {
        threadId = (await pool.query(`SELECT id FROM mail_threads WHERE booking_id = $1 AND channel = 'email' ORDER BY last_at DESC LIMIT 1`, [bookingId])).rows[0]?.id;
      }
      if (!threadId) {
        threadId = (await pool.query(`SELECT id FROM mail_threads WHERE lower(contact_email) = $1 AND channel = 'email' ORDER BY last_at DESC LIMIT 1`, [contact.email])).rows[0]?.id;
      }
      // Un correo enviado a alguien que nunca escribió (proveedores…) no abre
      // conversación. Los automáticos (recordatorio, reseña…) sí la abren, oculta
      // hasta que el cliente conteste: así su línea de contexto queda arriba.
      if (!threadId && out && !autoKind(m.subject)) { result.skipped++; continue; }

      const name = out ? null : personName(contact.name, m.subject, m.body);
      if (!threadId) {
        threadId = (
          await pool.query(
            `INSERT INTO mail_threads (subject, contact_email, contact_name, booking_id, last_at)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [String(m.subject || "").slice(0, 300) || null, contact.email, name, bookingId, sentAt],
          )
        ).rows[0].id;
      }
      await linkGmail(gThread, threadId);

      const auto = out ? autoKind(m.subject) : null;
      const ins = await pool.query(
        `INSERT INTO mail_messages (thread_id, rfc_id, gmail_id, direction, from_email, from_name, to_email, subject, body, attachments, sent_at, auto)
         VALUES ($1, $2, $11, $3, $4, $5, $6, $7, $8, $9, $10, $12)
         ON CONFLICT DO NOTHING RETURNING id`,
        [threadId, rfcId, out ? "out" : "in", contact.email && !out ? contact.email : from.email, name || from.name, to.email,
         String(m.subject || "").slice(0, 300) || null, body, Math.max(0, Number(m.attachments) || 0), sentAt, gmailId, auto],
      );
      if (!ins.rowCount) { result.duplicate++; continue; }
      // Los automáticos no mueven la conversación (ni último mensaje ni pendiente).
      if (auto) { result.added++; continue; }

      // Lo último recibido manda: a esa dirección se responde (Viator cambia
      // la dirección de relevo en cada mensaje). Asunto: el del correo, sin "Re:".
      await pool.query(
        `UPDATE mail_threads SET
           last_at = GREATEST(last_at, $2),
           last_snippet = CASE WHEN $2 >= last_at THEN $3 ELSE last_snippet END,
           last_direction = CASE WHEN $2 >= last_at THEN $4 ELSE last_direction END,
           -- Pendiente = el último mensaje es del cliente (le debemos respuesta).
           unread = CASE WHEN $2 >= last_at THEN (CASE WHEN $4 = 'in' THEN 1 ELSE 0 END) ELSE unread END,
           contact_email = CASE WHEN $4 = 'in' AND $2 >= last_at THEN $5 ELSE contact_email END,
           contact_name = COALESCE(contact_name, $6),
           booking_id = COALESCE(booking_id, $7)
         WHERE id = $1`,
        [threadId, sentAt, snippet(body), out ? "out" : "in", contact.email, name, bookingId],
      );
      result.added++;

      // Aviso al celular solo de lo recibido en las últimas 6 horas (no del
      // historial que entra la primera vez).
      if (!out && Date.now() - sentAt.getTime() < 6 * 3600 * 1000) {
        notifyMail({ threadId, channel: "email", name, contact: contact.email, text: snippet(body) || m.subject || "Mensaje nuevo" });
      }
    } catch (err) {
      console.error("mailInbound message error:", err);
      result.skipped++;
    }
  }
  linkOrphanThreads({ force: true }).catch((e) => console.error("linkOrphanThreads:", e.message));
  return res.json({ ok: true, ...result });
}

// Correos que manda el sistema solo (no son conversación). Devuelve el tipo o null.
const AUTO_KINDS = [
  ["reminder", /^(see you tomorrow:|nos vemos mañana:)/i],
  ["review", /(thank you for riding with us|gracias por cabalgar con nosotros)/i],
  ["payment", /^nature tours: payment received/i],
  ["checkout", /need a hand\?$/i],
  ["confirmation", /^nature tours: .+ - /i],
];
export function autoKind(subject) {
  const s = String(subject || "").trim();
  if (/^(re|fwd?|rv|res):/i.test(s)) return null; // una respuesta escrita por nosotros
  return AUTO_KINDS.find(([, re]) => re.test(s))?.[0] || null;
}

// ─── Bandeja (app) ────────────────────────────────────────────────────────────
// GET /api/mail/threads?q=
export async function listThreads(req, res) {
  const q = String(req.query.q || "").trim();
  // Une chats sin reserva (como mucho una vez por minuto; no frena la lista).
  linkOrphanThreads().catch((e) => console.error("linkOrphanThreads:", e.message));
  try {
    const r = await pool.query(
      `SELECT t.id, t.channel, t.subject, t.contact_email, t.contact_name, t.booking_id, t.last_at,
              t.last_snippet, t.last_direction, t.unread, t.flagged,
              b.source, b.external_ref, to_char(b.tour_date,'YYYY-MM-DD') AS tour_date,
              to_char(b.start_time,'HH24:MI') AS tour_time,
              CASE WHEN b.source = 'web' THEN pc.name ELSE b.manual_name END AS booking_name
       FROM mail_threads t
       LEFT JOIN bookings b ON b.id = t.booking_id
       LEFT JOIN LATERAL (
         SELECT c.name FROM payments p JOIN customers c ON c.id = p.customer_id
         WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1
       ) pc ON true
       WHERE EXISTS (SELECT 1 FROM mail_messages mm WHERE mm.thread_id = t.id AND mm.auto IS NULL)
         AND ($1 = '' OR t.contact_email ILIKE '%' || $1 || '%' OR t.contact_name ILIKE '%' || $1 || '%'
              OR t.subject ILIKE '%' || $1 || '%' OR b.external_ref ILIKE '%' || $1 || '%'
              OR b.manual_name ILIKE '%' || $1 || '%' OR pc.name ILIKE '%' || $1 || '%')
       ORDER BY t.last_at DESC
       LIMIT 100`,
      [q.replace(/[\\%_]/g, (c) => `\\${c}`)],
    );
    return res.json({
      ok: true,
      threads: r.rows.map((t) => ({
        id: t.id, channel: t.channel, subject: t.subject, email: t.contact_email,
        name: t.booking_name || t.contact_name || null,
        lastAt: t.last_at, snippet: t.last_snippet, lastDirection: t.last_direction, unread: t.unread, flagged: t.flagged,
        booking: t.booking_id ? { id: t.booking_id, source: t.source, externalRef: t.external_ref, date: t.tour_date, time: t.tour_time } : null,
      })),
    });
  } catch (err) {
    console.error("listThreads error:", err);
    return res.status(500).json({ ok: false, message: "Error cargando mensajes" });
  }
}

// GET /api/mail/unread
export async function unreadCount(req, res) {
  try {
    const r = await pool.query(`SELECT count(*)::int AS n FROM mail_threads t WHERE (unread > 0 OR flagged)
         AND EXISTS (SELECT 1 FROM mail_messages mm WHERE mm.thread_id = t.id AND mm.auto IS NULL)`);
    return res.json({ ok: true, unread: r.rows[0].n });
  } catch (err) {
    console.error("unreadCount error:", err);
    return res.status(500).json({ ok: false });
  }
}

// GET /api/mail/threads/:id   (marca como leída)
export async function getThread(req, res) {
  try {
    const t = await threadSummary(req.params.id);
    if (!t) return res.status(404).json({ ok: false, message: "No existe" });
    const m = await pool.query(
      `SELECT id, direction, from_email, from_name, subject, body, attachments, images, media, sent_by, sent_at, translation, auto, reactions
       FROM mail_messages WHERE thread_id = $1 ORDER BY sent_at, created_at`,
      [t.id],
    );
    // Abrirla la quita de pendientes (punto verde).
    if (t.unread) await pool.query(`UPDATE mail_threads SET unread = 0 WHERE id = $1`, [t.id]);
    const booking = t.booking_id ? mapBooking(await bookingContact(t.booking_id)) : null;
    return res.json({
      ok: true,
      thread: { id: t.id, channel: t.channel, subject: t.subject, email: t.contact_email, name: booking?.name || t.contact_name || null, booking, pending: t.unread > 0 },
      ai: aiReady(),
      messages: await Promise.all(m.rows.map(async (x) => ({
        id: x.id, direction: x.direction, fromEmail: x.from_email, fromName: x.from_name,
        subject: x.subject, body: x.body, attachments: x.attachments, images: x.images || [], sentBy: x.sent_by, sentAt: x.sent_at, translation: x.translation ?? null, lang: x.lang || null, auto: x.auto || null, reactions: x.reactions || null,
        media: await signMedia(x.media),
      }))),
    });
  } catch (err) {
    console.error("getThread error:", err);
    return res.status(500).json({ ok: false, message: "Error cargando la conversación" });
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Fotos: [{ data: "data:image/jpeg;base64,…", thumb: "data:image/jpeg;base64,…" }]
// (el teléfono las achica antes de mandarlas). Van como adjuntos del correo.
const IMG_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
export function parseImages(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > 6) throw new Error("Máximo 6 fotos por mensaje");
  return list.map((img, i) => {
    const m = IMG_RE.exec(String(img?.data || ""));
    const t = IMG_RE.exec(String(img?.thumb || ""));
    if (!m) throw new Error("Foto no válida");
    const buf = Buffer.from(m[2], "base64");
    if (buf.length > 4 * 1024 * 1024) throw new Error("Una foto es muy pesada");
    return {
      attachment: { filename: `foto-${i + 1}.${m[1] === "jpeg" ? "jpg" : m[1]}`, content: buf, contentType: `image/${m[1]}` },
      thumb: t && t[2].length < 200000 ? t[0] : null,
    };
  });
}

async function sendAndStore({ threadId, to, subject, body, inReplyTo, references, sentBy, images = [] }) {
  const info = await transporter.sendMail({
    from: `"Nature Tours La Fortuna" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text: body,
    html: `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#1f2937">${escapeHtml(body).replace(/\n/g, "<br>")}</div>`,
    ...(inReplyTo ? { inReplyTo, references } : {}),
    ...(images.length ? { attachments: images.map((x) => x.attachment) } : {}),
  });
  const now = new Date();
  const thumbs = images.map((x) => x.thumb).filter(Boolean);
  await pool.query(
    `INSERT INTO mail_messages (thread_id, rfc_id, direction, from_email, to_email, subject, body, attachments, images, sent_by, sent_at)
     VALUES ($1, $2, 'out', $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
    [threadId, info.messageId || null, OWN(), to, subject, body, images.length, thumbs.length ? JSON.stringify(thumbs) : null, sentBy, now],
  );
  const preview = snippet(body) || `📷 ${images.length} foto${images.length === 1 ? "" : "s"}`;
  await pool.query(
    `UPDATE mail_threads SET last_at = $2, last_snippet = $3, last_direction = 'out', unread = 0 WHERE id = $1`,
    [threadId, now, preview],
  );
}

// Responde en el mismo hilo (Re: asunto, In-Reply-To / References).
async function replyTo(t, body, sentBy, images = []) {
  const refs = await pool.query(
    `SELECT rfc_id FROM mail_messages WHERE thread_id = $1 AND rfc_id IS NOT NULL ORDER BY sent_at`,
    [t.id],
  );
  const ids = refs.rows.map((r) => r.rfc_id);
  const base = String(t.subject || "Nature Tours La Fortuna").replace(/^\s*((re|fwd?|rv)\s*:\s*)+/i, "");
  await sendAndStore({
    threadId: t.id, to: t.contact_email, subject: `Re: ${base}`, body,
    inReplyTo: ids[ids.length - 1], references: ids.slice(-10).join(" "), sentBy, images,
  });
}

// POST /api/mail/threads/:id/reply  { body }
export async function replyThread(req, res) {
  const body = String(req.body?.body || "").trim();
  let images;
  try { images = parseImages(req.body?.images); } catch (e) { return res.status(400).json({ ok: false, message: e.message }); }
  if (!body && !images.length && !req.body?.audio) return res.status(400).json({ ok: false, message: "Escribe el mensaje" });
  if (body.length > 10000) return res.status(400).json({ ok: false, message: "Mensaje muy largo" });
  try {
    const t = await threadSummary(req.params.id);
    if (!t) return res.status(404).json({ ok: false, message: "No existe" });
    if (t.channel === "whatsapp") {
      await sendWhatsappReply(t, body, req.guide.name, { images, audio: parseAudio(req.body?.audio) });
      return res.json({ ok: true });
    }
    await replyTo(t, body, req.guide.name, images);
    return res.json({ ok: true });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ ok: false, message: err.message });
    console.error("replyThread error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo enviar el correo" });
  }
}

// POST /api/mail/compose  { bookingId?, to?, subject, body }
// Abre una conversación nueva (o sigue la que ya existe con ese correo).
export async function composeMail(req, res) {
  const body = String(req.body?.body || "").trim();
  const subject = String(req.body?.subject || "").trim().slice(0, 300) || "Nature Tours La Fortuna";
  let images;
  try { images = parseImages(req.body?.images); } catch (e) { return res.status(400).json({ ok: false, message: e.message }); }
  if (!body && !images.length) return res.status(400).json({ ok: false, message: "Escribe el mensaje" });
  try {
    let bookingId = req.body?.bookingId || null;
    let to = parseAddress(req.body?.to || "").email;
    let name = null;
    if (bookingId) {
      const c = await bookingContact(bookingId);
      if (!c) return res.status(404).json({ ok: false, message: "Reserva no encontrada" });
      to = to || (c.email || "").toLowerCase();
      name = c.name || null;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return res.status(400).json({ ok: false, message: "Este cliente no tiene un correo válido" });
    }
    bookingId = bookingId || (await findBookingFor(to));
    const threadId = await deliver({ to, name, subject, body, bookingId, sentBy: req.guide.name, images });
    return res.json({ ok: true, threadId });
  } catch (err) {
    console.error("composeMail error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo enviar el correo" });
  }
}

// Manda un correo nuevo al cliente y lo deja en su conversación (si ya hay una
// con ese correo, se responde ahí). Josué y Andrés lo ven en Mensajes.
async function deliver({ to, name, subject, body, bookingId, sentBy, images = [] }) {
  {
    const existing = await pool.query(
      `SELECT id FROM mail_threads WHERE lower(contact_email) = $1 AND channel = 'email' ORDER BY last_at DESC LIMIT 1`,
      [to],
    );
    let threadId = existing.rows[0]?.id;
    if (threadId) {
      // Ya hay conversación con este correo: se responde ahí mismo.
      if (bookingId) await pool.query(`UPDATE mail_threads SET booking_id = COALESCE(booking_id, $2) WHERE id = $1`, [threadId, bookingId]);
      await replyTo(await threadSummary(threadId), body, sentBy, images);
      return threadId;
    }
    threadId = (
      await pool.query(
        `INSERT INTO mail_threads (subject, contact_email, contact_name, booking_id)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [subject, to, name, bookingId],
      )
    ).rows[0].id;
    await sendAndStore({ threadId, to, subject, body, sentBy, images });
    return threadId;
  }
}

// POST /api/mail/pay-link { bookingId, withFee, send }
// Link para pagar el saldo (monto fijo, calculado aquí). Todos menos solo lectura:
// guías y Mario solo pueden mandarlo; la conversación la ven solo Josué y Andrés.
const SITE = process.env.PUBLIC_SITE_URL || "https://naturetourslafortuna.com";
const MES_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MES_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function clock12(t) {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export async function payLink(req, res) {
  const bookingId = String(req.body?.bookingId || "");
  const withFee = true; // el saldo siempre lleva la comisión de PayPal (pedido 25 dic)
  try {
    const q = await pool.query(
      `SELECT b.source, b.subtotal, b.deposit_amount, b.manual_paid, b.paid_override, b.cash_collected_at,
              b.tour_language, pay.mode AS pay_mode, pay.amount AS pay_amount
       FROM bookings b
       LEFT JOIN LATERAL (SELECT p.mode, p.amount FROM payments p WHERE p.booking_id = b.id AND p.status = 'completed'
                          ORDER BY p.created_at DESC LIMIT 1) pay ON true
       WHERE b.id = $1 AND b.status <> 'cancelled'`,
      [bookingId],
    );
    const row = q.rows[0];
    const c = row && (await bookingContact(bookingId));
    if (!row || !c) return res.status(404).json({ ok: false, message: "Reserva no encontrada" });
    const due = computeBalanceDue(row);
    if (due <= 0) return res.status(400).json({ ok: false, message: "Esta reserva no debe nada" });
    // El chat puede pedir el idioma (conversación en español); si no, el de la reserva.
    const es = req.body?.lang ? req.body.lang === "es" : row.tour_language === "es";
    const [y, mo, d] = c.date.split("-").map(Number);
    const when = es ? `${d} ${MES_ES[mo - 1]} ${clock12(c.time)}` : `${MES_EN[mo - 1]} ${d}, ${clock12(c.time)}`;
    const desc = `${es ? "Saldo" : "Balance"} · ${c.tour_name} · ${when}${c.name ? ` · ${c.name}` : ""}`;
    const url = `${SITE}${es ? "/es/servicio" : "/service"}?${new URLSearchParams({ description: desc, amount: due.toFixed(2), ...(withFee ? { fee: "1" } : {}), b: bookingId })}`;
    const total = withFee ? Math.round(due * 1.054 * 100) / 100 : due;
    const first = (c.name || "").split(/\s+/)[0] || "";
    const fname = first ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "";
    if (!req.body?.send) {
      // Texto para WhatsApp (en el idioma de la reserva).
      const text = es
        ? `Hola${fname ? ` ${fname}` : ""}, aquí está el link para pagar el saldo de tu tour (${when}): ${url}`
        : `Hi${fname ? ` ${fname}` : ""}, here is the link to pay the remaining balance of your tour (${when}): ${url}`;
      return res.json({ ok: true, url, text, due, total, email: c.email || null, phone: c.phone || null, name: c.name || null });
    }

    const to = (c.email || "").toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.status(400).json({ ok: false, message: "Este cliente no tiene un correo válido" });
    const subject = es ? "Pago del saldo de tu tour – Nature Tours" : "Your tour balance – Nature Tours";
    const body = es
      ? `Hola${fname ? ` ${fname}` : ""},\n\nAquí está el link para pagar el saldo de tu tour (${when}):\n${url}\n\nMonto: $${total.toFixed(2)}${withFee ? " (incluye la comisión de PayPal)" : ""}.\n\n¡Gracias!\nNature Tours La Fortuna`
      : `Hi${fname ? ` ${fname}` : ""},\n\nHere is the link to pay the remaining balance of your tour (${when}):\n${url}\n\nAmount: $${total.toFixed(2)}${withFee ? " (includes the PayPal fee)" : ""}.\n\nThank you!\nNature Tours La Fortuna`;
    await deliver({ to, name: c.name || null, subject, body, bookingId, sentBy: req.guide.name });
    return res.json({ ok: true, url, sent: true });
  } catch (err) {
    console.error("payLink error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo crear el link" });
  }
}

// PATCH /api/mail/threads/:id  { bookingId }  (unir a mano a una reserva)
export async function linkThread(req, res) {
  try {
    // { flagged } → marca "hay que hacer algo" (la ven Josué y Andrés).
    if (req.body?.flagged !== undefined) {
      const r = await pool.query(`UPDATE mail_threads SET flagged = $2 WHERE id = $1 RETURNING id`, [req.params.id, !!req.body.flagged]);
      if (!r.rowCount) return res.status(404).json({ ok: false });
      return res.json({ ok: true });
    }
    // { done: true } → marcar como respondido (sale de pendientes).
    if (req.body?.done !== undefined) {
      const r = await pool.query(`UPDATE mail_threads SET unread = $2 WHERE id = $1 RETURNING id`, [req.params.id, req.body.done ? 0 : 1]);
      if (!r.rowCount) return res.status(404).json({ ok: false });
      return res.json({ ok: true });
    }
    const bookingId = req.body?.bookingId || null;
    const r = await pool.query(`UPDATE mail_threads SET booking_id = $2 WHERE id = $1 RETURNING id`, [req.params.id, bookingId]);
    if (!r.rowCount) return res.status(404).json({ ok: false });
    return res.json({ ok: true });
  } catch (err) {
    console.error("linkThread error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo unir la reserva" });
  }
}

// ─── Contacto de cada cliente ─────────────────────────────────────────────────
// GET /api/mail/contact/:bookingId
export async function getContact(req, res) {
  try {
    const c = await bookingContact(req.params.bookingId);
    if (!c) return res.status(404).json({ ok: false, message: "Reserva no encontrada" });
    // Guías y admins sin mensajes: solo el teléfono (llamar / WhatsApp).
    if (!req.guide?.canMail) {
      const { email, ...rest } = mapBooking(c);
      return res.json({ ok: true, contact: { ...rest, email: null, relay: false }, threadId: null, canMail: false });
    }
    const t = c.email
      ? await pool.query(
          `SELECT id, unread FROM mail_threads WHERE channel = 'email' AND (booking_id = $1 OR lower(contact_email) = lower($2))
           ORDER BY last_at DESC LIMIT 1`,
          [c.id, c.email],
        )
      : await pool.query(`SELECT id, unread FROM mail_threads WHERE booking_id = $1 AND channel = 'email' ORDER BY last_at DESC LIMIT 1`, [c.id]);
    return res.json({ ok: true, contact: mapBooking(c), threadId: t.rows[0]?.id || null, ai: aiReady(), canMail: true });
  } catch (err) {
    console.error("getContact error:", err);
    return res.status(500).json({ ok: false, message: "Error cargando el contacto" });
  }
}

// PATCH /api/mail/contact/:bookingId  { email, phone }
// Web: se guarda en el cliente. Manual/OTA: en la reserva.
export async function updateContact(req, res) {
  const email = req.body?.email == null ? undefined : String(req.body.email).trim().toLowerCase();
  const phone = req.body?.phone == null ? undefined : String(req.body.phone).trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, message: "Correo no válido" });
  }
  if (phone && phone.length > 40) return res.status(400).json({ ok: false, message: "Teléfono no válido" });
  try {
    const c = await bookingContact(req.params.bookingId);
    if (!c) return res.status(404).json({ ok: false, message: "Reserva no encontrada" });
    if (c.source === "web" && c.customer_id) {
      await pool.query(
        `UPDATE customers SET email = COALESCE($2, email), phone = COALESCE($3, phone) WHERE id = $1`,
        [c.customer_id, email === undefined ? null : email || null, phone === undefined ? null : phone || null],
      );
    } else {
      await pool.query(
        `UPDATE bookings SET
           manual_email = CASE WHEN $2::boolean THEN NULLIF($3, '') ELSE manual_email END,
           manual_phone = CASE WHEN $4::boolean THEN NULLIF($5, '') ELSE manual_phone END,
           updated_at = now()
         WHERE id = $1`,
        [c.id, email !== undefined, email ?? "", phone !== undefined, phone ?? ""],
      );
    }
    // Las conversaciones con ese correo quedan unidas a la reserva.
    if (email) await pool.query(`UPDATE mail_threads SET booking_id = $1 WHERE lower(contact_email) = $2 AND booking_id IS NULL AND channel = 'email'`, [c.id, email]);
    return res.json({ ok: true, contact: mapBooking(await bookingContact(c.id)) });
  } catch (err) {
    console.error("updateContact error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo guardar" });
  }
}

// ─── IA ───────────────────────────────────────────────────────────────────────
// POST /api/mail/threads/:id/translate → detecta el idioma de los mensajes que
// faltan (los últimos 30) y traduce al español los que no lo están. Se guarda:
// translation = '' significa "ya estaba en español". → { translations: {id: texto} }
export async function translateThread(req, res) {
  if (!aiReady()) return res.status(503).json({ ok: false, message: "La IA no está configurada" });
  try {
    const r = await pool.query(
      `SELECT id, body FROM mail_messages
       WHERE thread_id = $1 AND translation IS NULL AND auto IS NULL AND coalesce(trim(body), '') <> ''
       ORDER BY sent_at DESC LIMIT 30`,
      [req.params.id],
    );
    const translations = {};
    const langs = {};
    let failed = 0;
    await Promise.all(r.rows.map(async (m) => {
      try {
        const { lang, translation } = await readMessage(m.body);
        await pool.query(`UPDATE mail_messages SET translation = $2, lang = $3 WHERE id = $1`, [m.id, translation, lang]);
        translations[m.id] = translation;
        langs[m.id] = lang;
      } catch (e) { failed++; console.error("translate msg:", e.message); }
    }));
    return res.json({ ok: true, translations, langs, failed });
  } catch (err) {
    console.error("translateThread error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo traducir" });
  }
}

// Idioma de la conversación: el del último mensaje del cliente (inglés si no se sabe).
async function threadLang(threadId) {
  if (!threadId) return "en";
  const r = await pool.query(
    `SELECT lang FROM mail_messages WHERE thread_id = $1 AND direction = 'in' AND lang IS NOT NULL
     ORDER BY sent_at DESC LIMIT 1`,
    [threadId],
  );
  return r.rows[0]?.lang === "es" ? "es" : "en";
}

// POST /api/mail/assist { text, threadId? } → { original, final, action, target }
export async function assistText(req, res) {
  const text = String(req.body?.text || "");
  if (!text.trim()) return res.status(400).json({ ok: false, message: "Escribe algo primero" });
  try {
    const target = await threadLang(req.body?.threadId || null);
    const r = await prepareReply(text, target);
    return res.json({ ok: true, original: text, final: r.final, action: r.action, target });
  } catch (err) {
    if (!err.status) console.error("assistText error:", err);
    return res.status(err.status || 500).json({ ok: false, message: err.message || "No se pudo" });
  }
}
