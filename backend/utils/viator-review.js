// Revisión automática de cada pago semanal de Viator ("Payment Advice").
// Guarda cada línea del Excel (viator_payout_lines) y compara con las reservas:
//  - Reserva con descuento (monto negativo): contracargo o reembolso de algo ya pagado.
//  - Reserva en cero (+X y −X en el mismo pago) sin cancelar: Viator no la pagó.
//  - Reserva pagada por menos de lo esperado (ota_net).
//  - Tours de Viator hechos hace más de 9 días que no aparecen en ningún pago.
// Manda el resumen por correo y push a los admins (solo la primera vez que entra cada pago).
import { pool } from "../db.js";
import { transporter } from "../controllers/email.controller.js";
import { pushToAdmins } from "./push.js";

const ADMIN_EMAIL = "naturetourslafortuna@gmail.com";
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) => `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(2)}`;
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const dia = (ymd) => {
  if (!ymd) return "—";
  const [y, m, d] = ymd.split("-").map(Number);
  return `${d} ${MESES[m - 1]} ${y}`;
};

/** Guarda las líneas. Devuelve true si el pago es nuevo (no estaba guardado). */
export async function saveAdviceLines(advice) {
  const had = await pool.query(`SELECT 1 FROM viator_payout_lines WHERE pay_date = $1::date LIMIT 1`, [advice.payDate]);
  if (had.rowCount) return false;
  let i = 0;
  for (const l of advice.lines) {
    i += 1;
    await pool.query(
      `INSERT INTO viator_payout_lines (pay_date, line_no, ref, tour_date, amount, currency)
       VALUES ($1::date, $2, $3, $4::date, $5, $6) ON CONFLICT DO NOTHING`,
      [advice.payDate, i, l.ref, l.tourDate, Number.isFinite(l.amount) ? l.amount : 0, l.currency || "USD"],
    );
  }
  return true;
}

/** Arma la revisión de un pago ya guardado. */
export async function reviewAdvice(payDate) {
  const lines = (
    await pool.query(
      `SELECT ref, amount::float AS amount, currency, to_char(tour_date,'YYYY-MM-DD') AS tour_date
         FROM viator_payout_lines WHERE pay_date = $1::date ORDER BY line_no`,
      [payDate],
    )
  ).rows;
  const refs = [...new Set(lines.map((l) => l.ref))];
  const bk = new Map(
    (
      await pool.query(
        `SELECT external_ref, status, arrived, no_show, manual_name, ota_net::float AS ota_net,
                to_char(tour_date,'YYYY-MM-DD') AS tour_date, to_char(start_time,'HH24:MI') AS start_time
           FROM bookings WHERE external_ref = ANY($1)`,
        [refs],
      )
    ).rows.map((b) => [b.external_ref, b]),
  );
  // Lo pagado antes de este pago (para distinguir descuento de "no pagado").
  const before = new Map(
    (
      await pool.query(
        `SELECT ref, sum(amount)::float AS s FROM viator_payout_lines
          WHERE ref = ANY($1) AND pay_date < $2::date GROUP BY ref`,
        [refs, payDate],
      )
    ).rows.map((r) => [r.ref, r.s]),
  );

  const ok = [];
  const problems = [];
  for (const ref of refs) {
    const ls = lines.filter((l) => l.ref === ref);
    const net = round2(ls.reduce((s, l) => s + l.amount, 0));
    const b = bk.get(ref);
    const who = b
      ? `${b.manual_name || "—"} · tour ${dia(b.tour_date)} ${b.start_time}`
      : `tour ${dia(ls[0].tour_date)} · no está en el sistema`;
    const usd = ls.every((l) => l.currency === "USD");
    if (net < 0) {
      problems.push({
        ref, who, amount: net,
        why: (before.get(ref) || 0) > 0
          ? "Te lo habían pagado antes y ahora lo descontaron (contracargo o reembolso)."
          : "Descuento de una reserva.",
      });
    } else if (net === 0) {
      if (b && b.status !== "cancelled") {
        problems.push({
          ref, who, amount: 0,
          why: b.no_show
            ? "Lo pagaron y lo descontaron en el mismo pago: el cliente está marcado como NO LLEGÓ."
            : b.arrived
            ? "Lo pagaron y lo descontaron en el mismo pago: Viator no lo pagó, y el tour está marcado como hecho."
            : "Lo pagaron y lo descontaron en el mismo pago: Viator no lo pagó (¿no-show o reembolso?).",
        });
      } else {
        ok.push({ ref, who, amount: 0, note: b ? "cancelada (no se paga)" : "en cero" });
      }
    } else if (usd && b?.ota_net != null && net + 0.5 < b.ota_net) {
      problems.push({ ref, who, amount: net, why: `Pagó ${money(net)} y se esperaba ${money(b.ota_net)}.` });
    } else {
      ok.push({ ref, who, amount: net });
    }
  }

  // Tours de Viator ya hechos (más de 9 días antes del pago) sin ningún pago.
  const since = (await pool.query(`SELECT min(tour_date) AS d FROM viator_payout_lines`)).rows[0].d;
  const overdue = (
    await pool.query(
      `SELECT b.external_ref AS ref, b.manual_name, b.arrived, to_char(b.tour_date,'YYYY-MM-DD') AS tour_date,
              to_char(b.start_time,'HH24:MI') AS start_time, b.ota_net::float AS ota_net, b.no_show
         FROM bookings b
        WHERE b.source = 'viator' AND b.status <> 'cancelled'
          AND b.tour_date >= $2::date AND b.tour_date <= $1::date - 9
          AND NOT EXISTS (SELECT 1 FROM viator_payout_lines v
                           WHERE v.ref = b.external_ref AND v.amount > 0 AND v.pay_date <= $1::date)
        ORDER BY b.tour_date`,
      [payDate, since],
    )
  ).rows;

  const total = round2(lines.reduce((s, l) => s + (l.currency === "USD" ? l.amount : 0), 0));
  return { payDate, total, ok, problems, overdue };
}

export function adviceReviewHtml(r) {
  const nProb = r.problems.length + r.overdue.length;
  const row = (cells, color = "#111827") =>
    `<tr>${cells
      .map((c, i) => `<td style="padding:7px 8px;border-bottom:1px solid #eee;color:${color};${i === cells.length - 1 ? "text-align:right;white-space:nowrap" : ""}">${c}</td>`)
      .join("")}</tr>`;
  const table = (rows) => `<table style="width:100%;border-collapse:collapse;font-size:13px">${rows.join("")}</table>`;
  return `
  <div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#111827">
    <h2 style="margin:0 0 4px;color:#2f4a2f">Pago de Viator del ${dia(r.payDate)}: ${money(r.total)}</h2>
    <p style="margin:0 0 18px;color:${nProb ? "#b45309" : "#15803d"};font-weight:700">
      ${nProb ? `${nProb} cosa${nProb === 1 ? "" : "s"} para revisar` : "Todo en orden"}</p>
    ${r.problems.length ? `<h3 style="margin:18px 0 6px;font-size:15px">Para revisar</h3>${table(r.problems.map((p) =>
      row([`<b>${esc(p.ref)}</b><br><span style="color:#6b7280">${esc(p.who)}</span><br>${esc(p.why)}`, `<b>${money(p.amount)}</b>`], p.amount < 0 ? "#b91c1c" : "#111827")))}` : ""}
    ${r.overdue.length ? `<h3 style="margin:18px 0 6px;font-size:15px">Tours hechos que Viator todavía no paga</h3>${table(r.overdue.map((o) =>
      row([`<b>${esc(o.ref)}</b> · ${esc(o.manual_name || "—")}<br><span style="color:#6b7280">tour ${dia(o.tour_date)} ${o.start_time}${o.no_show ? " · marcado NO LLEGÓ" : o.arrived ? " · marcado como llegó" : ""}</span>`, o.ota_net != null ? money(o.ota_net) : "—"])))}` : ""}
    <h3 style="margin:18px 0 6px;font-size:15px">Pagadas bien (${r.ok.length})</h3>
    ${table(r.ok.map((o) => row([`${esc(o.ref)} · <span style="color:#6b7280">${esc(o.who)}${o.note ? ` · ${esc(o.note)}` : ""}</span>`, money(o.amount)])))}
    <p style="color:#9ca3af;font-size:12px;margin-top:18px">Revisión automática del Excel que manda finance@viator.com.</p>
  </div>`;
}

export async function sendAdviceReview(r) {
  const nProb = r.problems.length + r.overdue.length;
  await transporter
    .sendMail({
      from: `"Nature Tours System" <${process.env.EMAIL_USER}>`,
      to: ADMIN_EMAIL,
      subject: `Pago Viator ${dia(r.payDate)}: ${money(r.total)}${nProb ? ` · ${nProb} para revisar` : " · todo bien"}`,
      html: adviceReviewHtml(r),
    })
    .catch((e) => console.error("[viator review] correo:", e.message));
  pushToAdmins({
    title: `Pago de Viator: ${money(r.total)}`,
    body: nProb ? `${nProb} cosa(s) para revisar. Mira el correo.` : "Todo en orden",
    url: "/matamoros/finanzas",
    tag: `viator-advice-${r.payDate}`,
  }).catch(() => {});
}
