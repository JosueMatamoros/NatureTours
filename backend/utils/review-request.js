// Correos al cliente alrededor del tour (solo reservas directas de la web: son
// las únicas con correo del cliente; a las de Viator/GYG las contacta la plataforma):
//  - Recordatorio 24 h ANTES (hora, punto de encuentro, qué llevar, saldo a pagar).
//  - Reseña en Google 24 h DESPUÉS. Se salta "No llegó", canceladas y las
//    marcadas "No pedir reseña" (review_skip) en Asistencia.
// Una sola vez por reserva (reminder_sent_at / review_requested_at). Corre dentro
// de la revisión de cada 30 min (jobs/abandoned-checkouts.js): no despierta a Neon de más.
import { pool } from "../db.js";
import { computeBalanceDue } from "./balance.js";
import { transporter } from "../controllers/email.controller.js";

const SITE = "https://naturetourslafortuna.com";
const PLACE_ID = "ChIJda3yOwBzoI8RrEXNfW7ydd8";
export const REVIEW_URL = `https://search.google.com/local/writereview?placeid=${PLACE_ID}`;
const WHATSAPP = "50661824352";
export const MAPS_URL = `https://www.google.com/maps/search/?api=1&query=Nature+Tours+La+Fortuna&query_place_id=${PLACE_ID}`;

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ------------------------------------------------------------------ diseño
// Estilo editorial y cálido (sin emojis): crema + café + verde bosque + terracota,
// títulos en serif (Georgia: se ve igual en Gmail, Apple Mail y Outlook).
const C = {
  page: "#F4EFE6",
  card: "#FFFFFF",
  ink: "#2B241D",
  body: "#4A4036",
  muted: "#8A7E70",
  rule: "#E8E0D3",
  forest: "#2F4A2F",
  clay: "#B4532A",
  gold: "#C8963E",
  soft: "#FAF6EF",
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif";

function layout({ preheader, image, imageAlt, kicker, inner }) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<style>
  @keyframes ntPop { 0% { transform: scale(.92); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
  @keyframes ntPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(37,211,102,.45) } 50% { box-shadow: 0 0 0 10px rgba(37,211,102,0) } }
  .nt-card { animation: ntPop .5s ease-out both }
  .nt-card2 { animation: ntPop .5s .12s ease-out both }
  .nt-card3 { animation: ntPop .5s .24s ease-out both }
  .nt-card4 { animation: ntPop .5s .36s ease-out both }
  .nt-wa { animation: ntPulse 2.4s ease-in-out infinite }
  @media (prefers-reduced-motion: reduce) { .nt-card,.nt-card2,.nt-card3,.nt-card4,.nt-wa { animation: none } }
</style></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}">
<tr><td align="center" style="padding:20px 10px 28px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td style="padding:0 4px 12px;text-align:center;font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:3px;color:${C.forest};text-transform:uppercase">
      Nature Tours <span style="color:${C.gold}">&#183;</span> La Fortuna
    </td></tr>
    <tr><td style="background:${C.card};border-radius:24px;overflow:hidden">
      <img src="${image}" alt="${esc(imageAlt)}" width="560" style="display:block;width:100%;height:auto;border:0;border-radius:24px 24px 0 0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:26px 26px 4px;font-family:${SANS}">
          ${kicker ? `<p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:${C.clay}">${esc(kicker)}</p>` : ""}
          ${inner}
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:22px 8px 0;text-align:center;font-family:${SANS};font-size:12px;line-height:1.7;color:${C.muted}">
      Nature Tours La Fortuna &#183; Arenal, Costa Rica<br>
      <a href="${SITE}" style="color:${C.muted};text-decoration:underline">naturetourslafortuna.com</a>
      &nbsp;&#183;&nbsp; <a href="https://wa.me/${WHATSAPP}" style="color:${C.muted};text-decoration:underline">WhatsApp +506 6182-4352</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

const h1 = (text, accent) =>
  `<h1 style="margin:0 0 12px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.15;color:${C.ink}">${esc(text)}${
    accent ? ` <em style="color:${C.clay};font-style:italic">${esc(accent)}</em>` : ""
  }</h1>`;
const p = (html, extra = "") =>
  `<p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:${C.body};${extra}">${html}</p>`;
const button = (href, label, bg = C.forest) => `
  <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:8px auto 10px"><tr>
    <td style="background:${bg};border-radius:999px">
      <a href="${href}" target="_blank" style="display:inline-block;padding:15px 28px;font-family:${SANS};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:.2px">${esc(label)} &nbsp;&#8594;</a>
    </td></tr></table>`;
const signature = (sign, team) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 24px;border-top:1px solid ${C.rule}">
    <tr><td style="padding-top:16px;font-family:${SANS}">
      <p style="margin:0 0 4px;font-size:15px;color:${C.body}">${esc(sign)}</p>
      <p style="margin:0;font-family:${SERIF};font-style:italic;font-size:22px;color:${C.forest}">${esc(team)}</p>
    </td></tr></table>`;

// ------------------------------------------------------------------- reseña
const T = {
  en: {
    subject: (n) => `${n ? `${n}, thank` : "Thank"} you for riding with us`,
    pre: "If you have a minute, a few words on Google would mean the world to our family.",
    kicker: "Thank you",
    hello: (n) => (n ? `Dear ${n},` : "Hello,"),
    title: "It was a joy to ride", accent: "with you.",
    body: (tour) => `Thank you for joining us on the ${tour}. We're a small family business here in La Fortuna, and the horses, the trails and the people who come along are what we love most about our days.`,
    ask: "If you enjoyed it, would you leave us a few words on Google? It takes about a minute, and it's how other travelers find a small family like ours.",
    cta: "Share your experience on Google",
    tip: "Mentioning your guide or your horse by name is always a lovely touch, and photos are welcome too.",
    help: "And if anything could have been better, just reply to this email. We read every message ourselves.",
    sign: "With gratitude,", team: "The Nature Tours family",
    tours: { 1: "Night Walk", 2: "horseback ride" },
    alt: { 1: "Night walk in the rainforest of La Fortuna", 2: "Riders on horseback through the forest in La Fortuna" },
  },
  es: {
    subject: (n) => `${n ? `${n}, gracias` : "Gracias"} por cabalgar con nosotros`,
    pre: "Si tienes un minuto, unas palabras en Google significarían muchísimo para nuestra familia.",
    kicker: "Gracias",
    hello: (n) => (n ? `Hola ${n}:` : "Hola:"),
    title: "Fue un gusto cabalgar", accent: "contigo.",
    body: (tour) => `Gracias por acompañarnos en la ${tour}. Somos un pequeño negocio familiar aquí en La Fortuna, y los caballos, los senderos y las personas que nos visitan son lo que más disfrutamos de cada día.`,
    ask: "Si te gustó, ¿nos dejarías unas palabras en Google? Toma más o menos un minuto, y es como otros viajeros encuentran a una familia pequeña como la nuestra.",
    cta: "Contar tu experiencia en Google",
    tip: "Mencionar a tu guía o a tu caballo por su nombre siempre es un lindo detalle, y las fotos también son bienvenidas.",
    help: "Y si algo pudo haber sido mejor, solo responde este correo. Leemos cada mensaje nosotros mismos.",
    sign: "Con gratitud,", team: "La familia de Nature Tours",
    tours: { 1: "Caminata Nocturna", 2: "cabalgata" },
    alt: { 1: "Caminata nocturna en el bosque de La Fortuna", 2: "Jinetes a caballo por el bosque en La Fortuna" },
  },
};

export function reviewEmail({ name, tourId, lang }) {
  const t = T[lang === "es" ? "es" : "en"];
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  const id = tourId === 1 ? 1 : 2;
  const tour = t.tours[id];
  // Colores de la app (esmeralda + pizarra), igual que el recordatorio.
  const A = { em: "#059669", emDark: "#047857", emSoft: "#ECFDF5", emLine: "#A7F3D0", ink: "#0F172A", slate: "#64748B", amber: "#F59E0B" };
  const stars = `<p style="margin:0 0 10px;font-size:26px;line-height:1;letter-spacing:6px;color:${A.amber}">&#9733;&#9733;&#9733;&#9733;&#9733;</p>`;
  const inner = `
    ${p(esc(t.hello(first)), `color:${C.muted};margin-bottom:6px`)}
    ${h1(t.title, t.accent)}
    ${p(esc(t.body(tour)), "margin-bottom:18px")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="nt-card" style="margin:0 0 12px;border-radius:22px;background:${A.em};background-image:linear-gradient(135deg,${A.em},${A.emDark});box-shadow:0 10px 24px rgba(5,150,105,.25)">
      <tr><td style="padding:24px 22px 22px;text-align:center">
        <div style="width:48px;height:48px;margin:0 auto 12px;border-radius:16px;background:rgba(255,255,255,.18);text-align:center;line-height:48px"><img src="${SITE}/app/email/star.png" width="26" height="26" alt="" style="display:inline-block;vertical-align:middle;border:0"></div>
        ${stars}
        <p style="margin:0 0 18px;font-size:17px;line-height:1.55;color:#FFFFFF">${esc(t.ask)}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>
          <td class="nt-wa" style="background:#FFFFFF;border-radius:999px">
            <a href="${REVIEW_URL}" target="_blank" style="display:inline-block;padding:15px 28px;font-family:${SANS};font-size:16px;font-weight:800;color:${A.emDark};text-decoration:none">${esc(t.cta)} &nbsp;&#8594;</a>
          </td></tr></table>
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="nt-card2" style="margin:0 0 12px;border-radius:22px;background:${A.emSoft};border:1.5px solid ${A.emLine}">
      <tr><td style="padding:14px 18px;font-size:14px;line-height:1.55;color:${A.emDark}">${esc(t.tip)}</td></tr>
    </table>
    ${p(esc(t.help), `font-size:15px;color:${A.slate};margin-top:14px`)}
    ${signature(t.sign, t.team)}`;
  const html = layout({
    preheader: t.pre,
    image: id === 1 ? `${SITE}/app/notif-night.jpg` : `${SITE}/app/email-horse.jpg`,
    imageAlt: t.alt[id],
    kicker: "",
    inner,
  });
  return { subject: t.subject(first), html };
}

// ---------------------------------------------------------------- recordatorio
const R = {
  en: {
    subject: (tour, when) => `See you tomorrow: your ${tour}, ${when}`,
    kicker: "Tomorrow",
    hello: (n) => (n ? `Hi ${n},` : "Hello,"),
    title: "We'll see you", accent: "tomorrow.",
    intro: "We're so excited to ride with you through the rivers and rainforest of La Fortuna. Here's everything you need:",
    introNight: "The forest comes alive after dark. Here are the details for tomorrow night:",
    when: "When", tour: "Tour", people: "Group", where: "Meeting point", map: "Open in Google Maps",
    arrive: "Please arrive 15 minutes early so we can leave on time.",
    bring: "What to bring",
    bringHorse: ["Closed shoes or sneakers", "Long pants — much more comfortable in the saddle", "Sunscreen and insect repellent", "Water and a light rain jacket", "A camera for the volcano views"],
    bringNight: ["Closed shoes", "Long pants and long sleeves", "Insect repellent", "A light rain jacket", "Your phone or camera for the frogs"],
    balanceLabel: "To pay on the day of the tour", balanceNote: "Cash or SINPE at check-in",
    help: "Running late, need directions or have a question?",
    cta: "Message us on WhatsApp",
    sign: "See you soon,", team: "The Nature Tours family",
    tours: { 1: "Night Walk", 2: "Horseback Riding" },
    loc: "en-US",
  },
  es: {
    subject: (tour, when) => `Nos vemos mañana: tu ${tour}, ${when}`,
    kicker: "Mañana",
    hello: (n) => (n ? `Hola ${n}:` : "Hola:"),
    title: "Nos vemos", accent: "mañana.",
    intro: "¡Qué emoción cabalgar contigo entre ríos y bosque en La Fortuna! Aquí tienes todo lo que necesitas:",
    introNight: "El bosque cobra vida de noche. Estos son los detalles para mañana:",
    when: "Cuándo", tour: "Tour", people: "Grupo", where: "Punto de encuentro", map: "Abrir en Google Maps",
    arrive: "Por favor llega 15 minutos antes para salir a tiempo.",
    bring: "Qué llevar",
    bringHorse: ["Zapatos cerrados o tenis", "Pantalón largo — mucho más cómodo en la montura", "Bloqueador y repelente", "Agua y una capa liviana para la lluvia", "Una cámara para las vistas al volcán"],
    bringNight: ["Zapatos cerrados", "Pantalón largo y manga larga", "Repelente", "Una capa liviana para la lluvia", "Tu celular o cámara para las ranas"],
    balanceLabel: "A pagar el día del tour", balanceNote: "Efectivo o SINPE al llegar",
    help: "¿Vas tarde, necesitas indicaciones o tienes alguna duda?",
    cta: "Escríbenos por WhatsApp",
    sign: "Nos vemos pronto,", team: "La familia de Nature Tours",
    tours: { 1: "Caminata Nocturna", 2: "Cabalgata" },
    loc: "es-CR",
  },
};

export function reminderEmail({ name, tourId, lang, date, time, adults = 0, children = 0, balance = 0 }) {
  const t = R[lang === "es" ? "es" : "en"];
  const es = lang === "es";
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  const id = tourId === 1 ? 1 : 2;
  const tour = t.tours[id];
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const dayTxt = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(t.loc, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  const timeTxt = new Date(Date.UTC(2000, 0, 1, hh, mm)).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const ppl = (es
    ? [adults ? `${adults} adulto${adults === 1 ? "" : "s"}` : "", children ? `${children} niño${children === 1 ? "" : "s"}` : ""]
    : [adults ? `${adults} adult${adults === 1 ? "" : "s"}` : "", children ? `${children} child${children === 1 ? "" : "ren"}` : ""]
  ).filter(Boolean).join(", ");
  const money = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, "")}`;
  // Colores de la app (esmeralda + pizarra) para las tarjetas.
  const A = { em: "#059669", emDark: "#047857", emSoft: "#ECFDF5", emLine: "#A7F3D0", ink: "#0F172A", slate: "#64748B", line: "#E2E8F0", or: "#F97316", orSoft: "#FFF7ED", orLine: "#FED7AA" };
  const ICON = (n) => `${SITE}/app/email/${n}.png`;
  const bubble = (icon, bg) =>
    `<td width="56" valign="top" style="width:56px;padding-right:14px"><div style="width:44px;height:44px;border-radius:14px;background:${bg};text-align:center;line-height:44px"><img src="${ICON(icon)}" width="24" height="24" alt="" style="display:inline-block;vertical-align:middle;border:0"></div></td>`;
  const card = (cls, style, icon, iconBg, html) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="${cls}" style="margin:0 0 12px;border-radius:22px;${style}">
      <tr><td style="padding:18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${bubble(icon, iconBg)}<td valign="top">${html}</td></tr></table></td></tr>
    </table>`;
  const label = (txt, color) =>
    `<p style="margin:0 0 3px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${color}">${esc(txt)}</p>`;
  const arriveTitle = es ? "Llega 15 minutos antes" : "Arrive 15 minutes early";
  const arriveSub = es ? "Así acomodamos a todos y salimos a tiempo." : "So we can get everyone settled and leave on time.";
  const inner = `
    ${p(esc(t.hello(first)), `color:${C.muted};margin-bottom:6px`)}
    ${h1(t.title, t.accent)}
    <div style="height:6px;line-height:6px">&nbsp;</div>
    ${card("nt-card", `background:${A.em};background-image:linear-gradient(135deg,${A.em},${A.emDark});box-shadow:0 10px 24px rgba(5,150,105,.25)`, "clock", "rgba(255,255,255,.18)", `
      ${label(t.when, "#A7F3D0")}
      <p style="margin:0;font-family:${SERIF};font-size:38px;line-height:1.05;color:#FFFFFF">${esc(timeTxt)}</p>
      <p style="margin:4px 0 0;font-size:15px;color:#D1FAE5">${esc(cap(dayTxt))}</p>`)}
    <a href="${MAPS_URL}" target="_blank" style="display:block;text-decoration:none;color:inherit">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="nt-card2" style="margin:0 0 12px;border-radius:22px;background:#FFFFFF;border:1.5px solid ${A.emLine}">
      <tr><td style="padding:16px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        ${bubble("pin", A.em)}
        <td valign="middle">
          ${label(t.where, A.em)}
          <p style="margin:0;font-size:17px;font-weight:700;color:${A.ink}">Nature Tours La Fortuna</p>
          <p style="margin:2px 0 0;font-size:13px;font-weight:600;color:${A.emDark}">${esc(t.map)}</p>
        </td>
        <td width="48" valign="middle" align="right" style="width:48px">
          <div style="width:44px;height:44px;border-radius:999px;background:${A.em};text-align:center;line-height:44px;box-shadow:0 6px 14px rgba(5,150,105,.3)"><img src="${ICON("navigate-white")}" width="20" height="20" alt="${esc(t.map)}" style="display:inline-block;vertical-align:middle;border:0"></div>
        </td>
      </tr></table></td></tr>
    </table>
    </a>
    ${balance > 0 ? card("nt-card3", `background:${A.orSoft};border:1.5px solid ${A.orLine}`, "cash", A.or, `
      ${label(t.balanceLabel, "#C2410C")}
      <p style="margin:0;font-family:${SERIF};font-size:32px;line-height:1.1;color:${A.ink}">${esc(money(balance))}</p>
      <p style="margin:3px 0 0;font-size:14px;color:#9A3412">${esc(t.balanceNote)}</p>`) : ""}
    ${card("nt-card4", `background:#F8FAFC;border:1.5px solid ${A.line}`, "timer", A.ink, `
      <p style="margin:2px 0 2px;font-size:16px;font-weight:700;color:${A.ink}">${esc(arriveTitle)}</p>
      <p style="margin:0;font-size:14px;line-height:1.5;color:${A.slate}">${esc(arriveSub)}</p>`)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0"><tr><td align="center">
      <p style="margin:0 0 10px;font-size:14px;color:${A.slate}">${esc(t.help)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>
        <td class="nt-wa" style="background:#25D366;border-radius:999px">
          <a href="https://wa.me/${WHATSAPP}" target="_blank" style="display:inline-block;padding:13px 26px 13px 20px;font-family:${SANS};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none">
            <img src="${ICON("whatsapp")}" width="24" height="24" alt="" style="display:inline-block;vertical-align:middle;border:0;margin-right:8px"><span style="vertical-align:middle">${esc(t.cta)}</span>
          </a>
        </td></tr></table>
    </td></tr></table>
    ${signature(t.sign, t.team)}`;
  const html = layout({
    preheader: `${cap(dayTxt)} · ${timeTxt} — ${t.arrive}`,
    image: id === 1 ? `${SITE}/app/notif-night.jpg` : `${SITE}/app/email-horse.jpg`,
    imageAlt: tour,
    kicker: "",
    inner,
  });
  const whenShort = `${new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(t.loc, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}, ${timeTxt}`;
  return { subject: t.subject(es ? tour.toLowerCase() : tour, whenShort), html };
}

// ------------------------------------------------------------------- envío
const WEB_BOOKINGS = `
  SELECT b.id, b.tour_id, b.tour_language, to_char(b.tour_date,'YYYY-MM-DD') AS date,
         to_char(b.start_time,'HH24:MI') AS time, b.adults, b.children, b.subtotal, b.source,
         b.manual_paid, b.paid_override, b.deposit_amount, b.cash_collected_at,
         pay.mode AS pay_mode, pay.amount AS pay_amount, c.name, c.email
    FROM bookings b
    JOIN LATERAL (
      SELECT p.customer_id, p.mode, p.amount FROM payments p
       WHERE p.booking_id = b.id AND p.status = 'completed'
       ORDER BY p.created_at DESC LIMIT 1
    ) pay ON true
    JOIN customers c ON c.id = pay.customer_id
   WHERE b.source = 'web' AND b.status <> 'cancelled' AND c.email IS NOT NULL AND c.email <> ''`;
const START = `((b.tour_date + b.start_time) AT TIME ZONE 'America/Costa_Rica')`;

async function send(to, { subject, html }) {
  await transporter.sendMail({
    from: `"Nature Tours La Fortuna" <${process.env.EMAIL_USER}>`,
    to,
    replyTo: process.env.EMAIL_USER,
    subject,
    html,
  });
}

/** Recordatorios (tour en 12–24 h, reserva hecha hace >3 h) y reseñas (tour hace 24–72 h). */
export async function runCustomerEmails() {
  let reminders = 0;
  let reviews = 0;
  const due = (
    await pool.query(
      `${WEB_BOOKINGS} AND b.reminder_sent_at IS NULL
         AND ${START} BETWEEN now() + interval '12 hours' AND now() + interval '24 hours'
         AND b.created_at < now() - interval '3 hours'`,
    )
  ).rows;
  for (const r of due) {
    try {
      await send(r.email, reminderEmail({
        name: r.name, tourId: r.tour_id, lang: r.tour_language, date: r.date, time: r.time,
        adults: r.adults, children: r.children, balance: computeBalanceDue(r),
      }));
      await pool.query(`UPDATE bookings SET reminder_sent_at = now() WHERE id = $1`, [r.id]);
      reminders += 1;
    } catch (e) {
      console.error("[recordatorio] correo:", e.message);
    }
  }
  const after = (
    await pool.query(
      `${WEB_BOOKINGS} AND b.review_requested_at IS NULL AND NOT b.no_show AND NOT b.review_skip
         AND ${START} BETWEEN now() - interval '72 hours' AND now() - interval '24 hours'`,
    )
  ).rows;
  for (const r of after) {
    try {
      await send(r.email, reviewEmail({ name: r.name, tourId: r.tour_id, lang: r.tour_language }));
      await pool.query(`UPDATE bookings SET review_requested_at = now() WHERE id = $1`, [r.id]);
      reviews += 1;
    } catch (e) {
      console.error("[reseña] correo:", e.message);
    }
  }
  if (reminders || reviews) console.log(`[clientes] ${reminders} recordatorio(s), ${reviews} reseña(s)`);
  return { reminders, reviews };
}
