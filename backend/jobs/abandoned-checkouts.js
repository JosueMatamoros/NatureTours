// Pagos abandonados: alguien llenó sus datos y tocó PayPal (queda
// bookings.contact_customer_id) pero la reserva venció sin pago.
//
// Cada 30 minutos, para cada persona + fecha de tour:
//   1. Espera WAIT_MIN después del vencimiento (y a que no tenga otro intento abierto).
//   2. Si terminó pagando en otro intento → no hace nada.
//   3. Si no: avisa al admin (push + correo con su contacto y un botón a WhatsApp)
//      y le escribe al cliente con un link para terminar la reserva
//      (link personalizado con la misma fecha, hora, personas y precio).
// Un solo aviso por persona y fecha aunque lo haya intentado muchas veces
// (abandon_notified_at se marca en todos sus intentos).

import { pool } from "../db.js";
import { transporter } from "../controllers/email.controller.js";
import { pushToAdmins } from "../utils/push.js";
import { runCustomerEmails } from "../utils/review-request.js";

const WAIT_MIN = 30; // minutos después de vencida la reserva
// Cada 30 min (no 5): con 5 la base de datos de Neon nunca se dormía y
// gastaba las horas de cómputo del plan gratis.
const EVERY_MS = 30 * 60 * 1000;
const SITE = "https://naturetourslafortuna.com";
const WHATSAPP = "50661824352";
const ADMIN_EMAIL = "naturetourslafortuna@gmail.com";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function fmtDate(ymd, locale) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, {
    weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  });
}
function fmtTime(hm) {
  const [h, m] = hm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
function guests(b) {
  const parts = [`${b.adults} adult${b.adults === 1 ? "" : "s"}`];
  if (b.children > 0) parts.push(`${b.children} child${b.children === 1 ? "" : "ren"}`);
  if (b.babies > 0) parts.push(`${b.babies} bab${b.babies === 1 ? "y" : "ies"}`);
  return parts.join(", ");
}
const firstName = (n) => String(n || "").trim().split(/\s+/)[0] || "there";

async function findGroups() {
  const q = await pool.query(
    `SELECT b.id, b.contact_customer_id, b.tour_id, t.name AS tour_name,
            to_char(b.tour_date, 'YYYY-MM-DD') AS tour_date,
            to_char(b.start_time, 'HH24:MI') AS start_time,
            b.adults, b.children, b.babies, b.subtotal, b.total, b.created_at,
            (b.tour_date + b.start_time) > (now() AT TIME ZONE 'America/Costa_Rica') AS upcoming,
            c.name, c.email, c.phone
       FROM bookings b
       JOIN customers c ON c.id = b.contact_customer_id
       JOIN tours t ON t.id = b.tour_id
      WHERE b.abandon_notified_at IS NULL
        AND b.status IN ('pending', 'expired')
        AND b.expires_at < now() - make_interval(mins => $1)
        AND b.created_at > now() - interval '2 days'
      ORDER BY b.created_at`,
    [WAIT_MIN],
  );
  const groups = new Map();
  for (const r of q.rows) {
    const k = `${r.contact_customer_id}|${r.tour_date}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups.values()];
}

async function handleGroup(rows, opts = {}) {
  const last = rows[rows.length - 1];
  const custId = last.contact_customer_id;
  const firstAt = rows[0].created_at;

  // ¿Sigue intentando? (otro intento abierto o recién vencido) → esperar.
  const busy = await pool.query(
    `SELECT 1 FROM bookings
      WHERE contact_customer_id = $1 AND status = 'pending'
        AND expires_at > now() - make_interval(mins => $2) LIMIT 1`,
    [custId, WAIT_MIN],
  );
  if (busy.rowCount) return;

  // ¿Terminó pagando (cualquier fecha) después del primer intento?
  const paid = await pool.query(
    `SELECT 1 FROM payments p
      WHERE p.customer_id = $1 AND p.status = 'completed' AND p.created_at >= $2 LIMIT 1`,
    [custId, firstAt],
  );

  // Marca todos sus intentos (evita avisos dobles si hay dos instancias).
  const claim = await pool.query(
    `UPDATE bookings SET abandon_notified_at = now()
      WHERE id = ANY($1::uuid[]) AND abandon_notified_at IS NULL RETURNING id`,
    [rows.map((r) => r.id)],
  );
  if (!claim.rowCount || paid.rowCount) return;

  // Link para terminar la reserva: mismos datos y precio que vio.
  let link = null;
  if (last.upcoming) {
    const l = await pool.query(
      `INSERT INTO special_links (tour_id, tour_date, start_time, adults, children, babies, custom_subtotal, note)
       VALUES ($1, $2::date, $3::time, $4, $5, $6, $7, $8) RETURNING id`,
      [last.tour_id, last.tour_date, last.start_time, last.adults, last.children, last.babies,
        last.subtotal, `Pago no terminado: ${last.name} (${last.email})`],
    );
    link = `${SITE}/link/${l.rows[0].id}`;
  }

  await notifyAdmin(last, rows.length, link, opts);
  if (link && last.email) await emailCustomer(last, link);
  console.log(`[abandonados] aviso: ${last.email} ${last.tour_date} (${rows.length} intento(s))`);
}

async function notifyAdmin(b, attempts, link, { push = true } = {}) {
  const fecha = fmtDate(b.tour_date, "es-CR");
  const intentos = attempts > 1 ? ` (${attempts} intentos)` : "";
  if (push) pushToAdmins({
    title: "🛒 Reserva sin terminar de pagar",
    body: `${b.name} · ${fecha} ${b.start_time} · ${guests(b)} · $${b.total}${intentos}`,
    url: "/matamoros/links",
    tag: `abandoned-${b.id}`,
  }).catch(() => {});

  const waText = `Hi ${firstName(b.name)}! This is Nature Tours La Fortuna. We noticed you tried to book our ${b.tour_name} for ${fmtDate(b.tour_date, "en-US")} but the payment didn't go through. Can we help you finish your booking?${link ? ` You can pay here: ${link}` : ""}`;
  const phone = String(b.phone || "").replace(/\D/g, "");
  const row = (k, v) => `<tr><td style="padding:6px 0;color:#6b7280;width:130px">${k}</td><td style="padding:6px 0;color:#111827;font-weight:600">${v}</td></tr>`;
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111827">
    <h2 style="color:#2f4a2f;margin:0 0 4px">Reserva sin terminar de pagar</h2>
    <p style="color:#6b7280;margin:0 0 16px">Llenó sus datos y tocó PayPal, pero no pagó${intentos}.
      ${link ? "Ya se le envió un correo con un link para terminar." : "La fecha ya pasó: no se le escribió."}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${row("Cliente", esc(b.name))}
      ${row("Correo", `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>`)}
      ${row("Teléfono", esc(b.phone || "—"))}
      ${row("Tour", esc(b.tour_name))}
      ${row("Fecha", `${esc(fecha)} · ${esc(b.start_time)}`)}
      ${row("Personas", esc(guests(b)))}
      ${row("Total", `$${esc(b.total)}`)}
      ${link ? row("Link de pago", `<a href="${link}">${link}</a>`) : ""}
    </table>
    ${phone ? `<p style="margin:20px 0"><a href="https://wa.me/${phone}?text=${encodeURIComponent(waText)}"
      style="background:#25D366;color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:700">Escribirle por WhatsApp</a></p>` : ""}
  </div>`;

  await transporter
    .sendMail({
      from: `"Nature Tours System" <${process.env.EMAIL_USER}>`,
      to: ADMIN_EMAIL,
      subject: `🛒 Sin terminar de pagar: ${b.name} · ${b.tour_date} · ${b.adults + b.children} personas`,
      html,
    })
    .catch((e) => console.error("[abandonados] correo admin:", e.message));
}

export async function emailCustomer(b, link) {
  const date = fmtDate(b.tour_date, "en-US");
  const wa = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hi! I had trouble booking the ${b.tour_name} for ${date}.`)}`;
  const html = `
  <div style="background:#ffffff;padding:16px 0;font-family:Arial,sans-serif">
   <div style="max-width:520px;margin:auto;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #e5e7eb">
    <img src="${SITE}/app/email-horse.jpg" alt="Horseback riding in La Fortuna" width="520" style="display:block;width:100%;height:auto">
    <div style="padding:24px">
      <h1 style="margin:0 0 8px;font-size:22px;color:#2B241D">Hi ${esc(firstName(b.name))}, need a hand?</h1>
      <p style="margin:0 0 16px;color:#4b5563;line-height:1.55">We noticed you started booking with us but the payment didn't go through.
        No worries, it happens! We saved your spot details so you can finish in one click.</p>
      <div style="background:#f3f6f1;border-left:4px solid #2f4a2f;border-radius:10px;padding:14px 16px;margin:0 0 20px;color:#2B241D;font-size:14px;line-height:1.7">
        <strong>${esc(b.tour_name)}</strong><br>
        ${esc(date)} · ${esc(fmtTime(b.start_time))}<br>
        ${esc(guests(b))} · <strong>$${esc(b.total)}</strong>
      </div>
      <a href="${link}" style="display:block;text-align:center;background:#2f4a2f;color:#fff;padding:14px;border-radius:12px;text-decoration:none;font-weight:700;font-size:16px">Finish my booking</a>
      <p style="margin:20px 0 10px;color:#4b5563;font-size:14px;text-align:center">Having trouble with the card or PayPal? We'll help you book.</p>
      <a href="${wa}" style="display:block;text-align:center;background:#25D366;color:#fff;padding:14px;border-radius:12px;text-decoration:none;font-weight:700;font-size:16px">💬 Chat with us on WhatsApp</a>
      <p style="margin:22px 0 0;color:#4b5563;font-size:14px">Pura vida,<br>Nature Tours La Fortuna</p>
    </div>
   </div>
   <p style="text-align:center;color:#9ca3af;font-size:12px;margin:14px 0 0">If you already booked or changed your plans, just ignore this email.</p>
  </div>`;

  await transporter
    .sendMail({
      from: `"Nature Tours" <${process.env.EMAIL_USER}>`,
      to: b.email,
      replyTo: ADMIN_EMAIL,
      subject: `Your ${b.tour_name} on ${date} — need a hand?`,
      html,
    })
    .catch((e) => console.error("[abandonados] correo cliente:", e.message));
}

// opts.push=false: sin push a los admins (pruebas).
export async function runAbandonedCheckouts(opts = {}) {
  const groups = await findGroups();
  for (const g of groups) {
    try {
      await handleGroup(g, opts);
    } catch (e) {
      console.error("[abandonados] error:", e.message);
    }
  }
  return groups.length;
}

export function startAbandonedCheckouts() {
  // En el mismo tick (no despierta a Neon de más): recordatorio 24 h antes y reseña 24 h después.
  const tick = () =>
    runAbandonedCheckouts()
      .catch((e) => console.error("[abandonados]", e.message))
      .then(() => runCustomerEmails())
      .catch((e) => console.error("[clientes]", e.message));
  setTimeout(tick, 60 * 1000);
  setInterval(tick, EVERY_MS);
}
