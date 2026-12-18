// Pago mensual de GetYourGuide ("Your payment is confirmed - GPS…").
// GYG paga una vez al mes (hacia el día 2–5) TODO lo del mes anterior, y su
// correo/factura solo trae el TOTAL (no el detalle por reserva). Entonces:
//  1. Se anota solo en Finanzas → Pagos de las OTAs (provider 'gyg').
//  2. Se compara con lo que dice el sistema: suma de ota_net de las reservas
//     GYG no canceladas con tour en ese mes. Si no cuadra, avisa cuánto falta
//     y lista las reservas del mes (marcando "no llegó" / sin precio).
// Correo + push a los admins solo la primera vez que entra cada pago.
import { pool } from "../db.js";
import { transporter } from "../controllers/email.controller.js";
import { pushToAdmins } from "./push.js";

const ADMIN_EMAIL = "naturetourslafortuna@gmail.com";
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) => `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(2)}`;
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// Meses en inglés y español (GYG manda "02 Diciembre 2026").
const MONTH_NUM = {
  jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8,
  sep: 9, set: 9, oct: 10, nov: 11, dec: 12, dic: 12,
};
const pad = (n) => String(n).padStart(2, "0");

function toText(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

/** { ref, amount, payDate } o null si no es un correo de pago de GYG. */
export function parseGygPayment({ from = "", subject = "", body = "" }) {
  if (!/getyourguide/i.test(from) || !/payment is confirmed/i.test(subject)) return null;
  const text = toText(body);
  const ref = (subject.match(/GPS\d+/i) || text.match(/GPS\d+/i) || [])[0];
  const amt = text.match(/Amount\s*([\d.,]+)\s*USD/i);
  const date = text.match(/Date\s*(\d{1,2})\s+([A-Za-zé]+)\s+(\d{4})/i);
  if (!ref || !amt || !date) return null;
  const month = MONTH_NUM[date[2].slice(0, 3).toLowerCase()];
  if (!month) return null;
  return {
    ref: ref.toUpperCase(),
    amount: Number(amt[1].replace(/,/g, "")),
    payDate: `${date[3]}-${pad(month)}-${pad(date[1])}`,
  };
}

/** Mes que paga: el anterior a la fecha del pago. → { from, to, label } */
function paidMonth(payDate) {
  const [y, m] = payDate.split("-").map(Number);
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(last)}`, label: `${MESES[pm - 1]} ${py}` };
}

/** Anota el pago en Finanzas. Devuelve true solo si es nuevo. */
export async function recordGygPayment(p) {
  const sourceRef = `gyg-payment-${p.ref}`;
  const had = await pool.query(`SELECT 1 FROM finance_payments WHERE source_ref = $1`, [sourceRef]);
  if (had.rowCount) return false;
  const { label } = paidMonth(p.payDate);
  const note = `GYG · pago de ${label.split(" ")[0]} · ${p.ref} · automático`;
  // Si alguien ya lo anotó a mano (mismo monto, fecha cercana), se adopta.
  const manual = await pool.query(
    `SELECT id FROM finance_payments
      WHERE provider = 'gyg' AND source_ref IS NULL AND amount = $1 AND abs(paid_at - $2::date) <= 5
      ORDER BY abs(paid_at - $2::date) LIMIT 1`,
    [p.amount, p.payDate],
  );
  if (manual.rowCount) {
    await pool.query(`UPDATE finance_payments SET paid_at = $2::date, note = $3, source_ref = $4 WHERE id = $1`, [
      manual.rows[0].id, p.payDate, note, sourceRef,
    ]);
  } else {
    await pool.query(
      `INSERT INTO finance_payments (provider, amount, paid_at, note, source_ref) VALUES ('gyg', $1, $2::date, $3, $4)`,
      [p.amount, p.payDate, note, sourceRef],
    );
  }
  return true;
}

export async function reviewGygPayment(p) {
  const month = paidMonth(p.payDate);
  const rows = (
    await pool.query(
      `SELECT b.external_ref AS ref, b.manual_name AS name, to_char(b.tour_date,'YYYY-MM-DD') AS tour_date,
              to_char(b.start_time,'HH24:MI') AS start_time, b.ota_net::float AS net, b.no_show, b.arrived
         FROM bookings b
        WHERE b.source = 'gyg' AND b.status <> 'cancelled'
          AND b.tour_date BETWEEN $1::date AND $2::date
        ORDER BY b.tour_date, b.start_time`,
      [month.from, month.to],
    )
  ).rows;
  const expected = round2(rows.reduce((s, r) => s + (r.net || 0), 0));
  const diff = round2(p.amount - expected);
  return {
    ...p,
    month,
    rows,
    expected,
    diff,
    ok: Math.abs(diff) < 0.5,
    noPrice: rows.filter((r) => r.net == null).length,
  };
}

function reviewHtml(r) {
  const head = r.ok
    ? `<p style="margin:0 0 18px;color:#15803d;font-weight:700">Todo pagado: cuadra exacto con las ${r.rows.length} reservas de ${r.month.label}.</p>`
    : `<p style="margin:0 0 6px;color:#b45309;font-weight:700">No cuadra: ${r.diff < 0 ? `faltan ${money(-r.diff)}` : `pagaron ${money(r.diff)} de más`}.</p>
       <p style="margin:0 0 18px;color:#6b7280;font-size:13px">GetYourGuide solo manda el total, no dice qué reserva falta. Revisá las marcadas abajo${r.diff < 0 ? " (un «no llegó» que no pagaron, un reembolso o un cambio de precio)" : ""}. El detalle por reserva está en el portal de GYG → Pagos.</p>`;
  const rows = r.rows
    .map((b) => {
      const flag = b.no_show ? " · <b style='color:#b91c1c'>NO LLEGÓ</b>" : b.net == null ? " · <b style='color:#b45309'>sin precio en el sistema</b>" : "";
      return `<tr><td style="padding:7px 8px;border-bottom:1px solid #eee">${esc(b.ref)} · ${esc(b.name || "—")}<br><span style="color:#6b7280">tour ${esc(b.tour_date)} ${esc(b.start_time)}${flag}</span></td><td style="padding:7px 8px;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${b.net != null ? money(b.net) : "—"}</td></tr>`;
    })
    .join("");
  return `
  <div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#111827">
    <h2 style="margin:0 0 4px;color:#2f4a2f">Pago de GetYourGuide de ${esc(r.month.label)}: ${money(r.amount)}</h2>
    ${head}
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:14px">
      <tr><td style="padding:4px 0">Pagó GetYourGuide (${esc(r.ref)}, ${esc(r.payDate)})</td><td style="text-align:right"><b>${money(r.amount)}</b></td></tr>
      <tr><td style="padding:4px 0">Esperado según el sistema</td><td style="text-align:right"><b>${money(r.expected)}</b></td></tr>
    </table>
    <h3 style="margin:18px 0 6px;font-size:15px">Reservas de GYG de ${esc(r.month.label)} (${r.rows.length})</h3>
    <table style="width:100%;border-collapse:collapse;font-size:13px">${rows}</table>
    <p style="color:#9ca3af;font-size:12px;margin-top:18px">Revisión automática del correo «Your payment is confirmed» de GetYourGuide.</p>
  </div>`;
}

export async function sendGygReview(r) {
  const status = r.ok ? "todo pagado" : r.diff < 0 ? `faltan ${money(-r.diff)}` : `${money(r.diff)} de más`;
  await transporter
    .sendMail({
      from: `"Nature Tours System" <${process.env.EMAIL_USER}>`,
      to: ADMIN_EMAIL,
      subject: `Pago GetYourGuide ${r.month.label}: ${money(r.amount)} · ${status}`,
      html: reviewHtml(r),
    })
    .catch((e) => console.error("[gyg review] correo:", e.message));
  pushToAdmins({
    title: `Pago de GetYourGuide: ${money(r.amount)}`,
    body: r.ok ? `Todo pagado (${r.month.label})` : `${status} en ${r.month.label}. Mira el correo.`,
    url: "/matamoros/finanzas",
    tag: `gyg-payment-${r.ref}`,
  }).catch(() => {});
}
