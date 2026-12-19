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
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}">
<tr><td align="center" style="padding:28px 12px 40px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td style="padding:0 4px 16px;text-align:center;font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:3px;color:${C.forest};text-transform:uppercase">
      Nature Tours <span style="color:${C.gold}">&#183;</span> La Fortuna
    </td></tr>
    <tr><td style="background:${C.card};border-radius:6px;overflow:hidden">
      <img src="${image}" alt="${esc(imageAlt)}" width="560" style="display:block;width:100%;height:auto;border:0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:36px 40px 8px;font-family:${SANS}">
          <p style="margin:0 0 14px;font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:${C.clay}">${esc(kicker)}</p>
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
  `<h1 style="margin:0 0 18px;font-family:${SERIF};font-weight:400;font-size:32px;line-height:1.18;color:${C.ink}">${esc(text)}${
    accent ? ` <em style="color:${C.clay};font-style:italic">${esc(accent)}</em>` : ""
  }</h1>`;
const p = (html, extra = "") =>
  `<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:${C.body};${extra}">${html}</p>`;
const button = (href, label) => `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 10px"><tr>
    <td style="background:${C.forest};border-radius:8px">
      <a href="${href}" target="_blank" style="display:inline-block;padding:16px 30px;font-family:${SANS};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:.2px">${esc(label)} &nbsp;&#8594;</a>
    </td></tr></table>`;
const signature = (sign, team) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 34px;border-top:1px solid ${C.rule}">
    <tr><td style="padding-top:22px;font-family:${SANS}">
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
  const stars = `<p style="margin:0 0 6px;font-size:20px;letter-spacing:5px;color:${C.gold}">&#9733;&#9733;&#9733;&#9733;&#9733;</p>`;
  const inner = `
    ${p(esc(t.hello(first)), `color:${C.muted};margin-bottom:10px`)}
    ${h1(t.title, t.accent)}
    ${p(esc(t.body(tour)))}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 6px;background:${C.soft};border-left:3px solid ${C.gold};border-radius:0 6px 6px 0">
      <tr><td style="padding:22px 24px">
        ${stars}
        ${p(esc(t.ask), `color:${C.ink};margin-bottom:14px`)}
        ${button(REVIEW_URL, t.cta)}
        <p style="margin:10px 0 0;font-size:13px;line-height:1.6;color:${C.muted}">${esc(t.tip)}</p>
      </td></tr>
    </table>
    ${p(esc(t.help), `font-size:15px;color:${C.muted};margin-top:22px`)}
    ${signature(t.sign, t.team)}`;
  const html = layout({
    preheader: t.pre,
    image: id === 1 ? `${SITE}/app/notif-night.jpg` : `${SITE}/app/email-horse.jpg`,
    imageAlt: t.alt[id],
    kicker: t.kicker,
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
    intro: "The horses are rested and the trails are ready. Here are the details for your ride:",
    introNight: "The forest comes alive after dark. Here are the details for tomorrow night:",
    when: "When", tour: "Tour", people: "Group", where: "Meeting point", map: "Open in Google Maps",
    arrive: "Please arrive 15 minutes early so we can get everyone settled and leave on time.",
    bring: "What to bring",
    bringHorse: ["Closed shoes or sneakers", "Long pants — much more comfortable in the saddle", "Sunscreen and insect repellent", "Water and a light rain jacket", "A camera for the volcano views"],
    bringNight: ["Closed shoes", "Long pants and long sleeves", "Insect repellent", "A light rain jacket", "Your phone or camera for the frogs"],
    balanceLabel: "To pay on the day", balanceNote: "Cash or SINPE",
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
    intro: "Los caballos están descansados y los senderos listos. Estos son los detalles de tu cabalgata:",
    introNight: "El bosque cobra vida de noche. Estos son los detalles para mañana:",
    when: "Cuándo", tour: "Tour", people: "Grupo", where: "Punto de encuentro", map: "Abrir en Google Maps",
    arrive: "Por favor llega 15 minutos antes para acomodar a todos y salir a tiempo.",
    bring: "Qué llevar",
    bringHorse: ["Zapatos cerrados o tenis", "Pantalón largo — mucho más cómodo en la montura", "Bloqueador y repelente", "Agua y una capa liviana para la lluvia", "Una cámara para las vistas al volcán"],
    bringNight: ["Zapatos cerrados", "Pantalón largo y manga larga", "Repelente", "Una capa liviana para la lluvia", "Tu celular o cámara para las ranas"],
    balanceLabel: "A pagar el día del tour", balanceNote: "Efectivo o SINPE",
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
  const row = (label, value, last = false) => `
    <tr>
      <td style="padding:13px 0;${last ? "" : `border-bottom:1px solid ${C.rule};`}width:38%;vertical-align:top;font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:${C.muted}">${esc(label)}</td>
      <td style="padding:13px 0;${last ? "" : `border-bottom:1px solid ${C.rule};`}font-size:16px;line-height:1.5;color:${C.ink}">${value}</td>
    </tr>`;
  const items = (id === 1 ? t.bringNight : t.bringHorse)
    .map((x) => `<tr><td style="width:18px;vertical-align:top;padding:5px 0;color:${C.gold};font-size:15px">&#8212;</td><td style="padding:5px 0;font-size:15px;line-height:1.5;color:${C.body}">${esc(x)}</td></tr>`)
    .join("");
  const inner = `
    ${p(esc(t.hello(first)), `color:${C.muted};margin-bottom:10px`)}
    ${h1(t.title, t.accent)}
    ${p(esc(id === 1 ? t.introNight : t.intro))}
    <p style="margin:22px 0 2px;font-family:${SERIF};font-size:44px;line-height:1;color:${C.forest}">${esc(timeTxt)}</p>
    <p style="margin:0 0 18px;font-size:15px;color:${C.muted}">${esc(cap(dayTxt))}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.rule};font-family:${SANS}">
      ${row(t.tour, esc(tour))}
      ${row(t.people, esc(ppl))}
      ${row(t.where, `Nature Tours La Fortuna<br><a href="${MAPS_URL}" target="_blank" style="font-size:14px;color:${C.clay};text-decoration:underline">${esc(t.map)}</a>`, !(balance > 0))}
      ${balance > 0 ? row(t.balanceLabel, `<b>${esc(money(balance))}</b> <span style="font-size:13px;color:${C.muted}">&#183; ${esc(t.balanceNote)}</span>`, true) : ""}
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;background:${C.soft};border-left:3px solid ${C.forest};border-radius:0 6px 6px 0">
      <tr><td style="padding:16px 20px;font-size:15px;line-height:1.55;color:${C.ink}">${esc(t.arrive)}</td></tr>
    </table>
    <h2 style="margin:28px 0 8px;font-family:${SERIF};font-weight:400;font-size:22px;color:${C.ink}">${esc(t.bring)}</h2>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table>
    ${p(esc(t.help), "margin-top:26px;margin-bottom:10px")}
    ${button(`https://wa.me/${WHATSAPP}`, t.cta)}
    ${signature(t.sign, t.team)}`;
  const html = layout({
    preheader: `${cap(dayTxt)} · ${timeTxt} — ${t.arrive}`,
    image: id === 1 ? `${SITE}/app/notif-night.jpg` : `${SITE}/app/email-horse.jpg`,
    imageAlt: tour,
    kicker: t.kicker,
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
