// Correos al cliente alrededor del tour:
//  - Recordatorio 24 h ANTES (solo web: hora, punto de encuentro, saldo a pagar).
//  - Reseña a las 7:30 PM del día del tour (6 PM → día siguiente), SOLO a los
//    que llegaron y si el guía/admin la activó en el portal
//    (review_wanted; sirve de recordatorio cuando al guía se le olvidó el QR).
//    Web → correo con botones a Google y Tripadvisor.
//    Viator/GYG → mensaje de texto al correo de relevo (llega en la app de la
//    OTA). Sin links externos: se pide la reseña en esa misma plataforma.
// Una sola vez por reserva (reminder_sent_at / review_requested_at). Corre dentro
// de la revisión de cada 30 min (jobs/abandoned-checkouts.js): no despierta a Neon de más.
import { pool } from "../db.js";
import { computeBalanceDue } from "./balance.js";
import { transporter } from "../controllers/email.controller.js";
import { albumLinkForBooking } from "../controllers/albums.controller.js";

const SITE = "https://naturetourslafortuna.com";
const PLACE_ID = "ChIJda3yOwBzoI8RrEXNfW7ydd8";
export const TRIPADVISOR_URL =
  "https://www.tripadvisor.com/AttractionProductReview-g17484635-d34402371-Horseback_Riding_Adventure_in_La_Fortuna_with_River_Crossings-La_Fortuna_La_Fort.html";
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
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<style>
  /* Gmail (iPhone/Android) en modo oscuro invierte los colores: esto deja el texto blanco en blanco. */
  u + .body .gm-screen { background:#000; mix-blend-mode:screen; }
  u + .body .gm-diff { background:#000; mix-blend-mode:difference; }
  /* Modo oscuro propio: Apple Mail (iPhone/Mac), Outlook y la app Correo. */
  @media (prefers-color-scheme: dark) {
    .nt-page { background:#0B0F0E !important; }
    .nt-card { background:#151B19 !important; }
    .nt-ink { color:#F1F5F9 !important; }
    .nt-body { color:#CBD5E1 !important; }
    .nt-muted { color:#94A3B8 !important; }
    .nt-brand { color:#6EE7B7 !important; }
    .nt-accent { color:#F0A27A !important; }
    .nt-rule { border-color:#26302D !important; }
    .nt-maps { background:#0F241C !important; border-color:#1F5140 !important; }
    .nt-maps-sub { color:#6EE7B7 !important; }
    .nt-slate { background:#1B2321 !important; border-color:#2A3532 !important; }
    .nt-orange { background:#2A1A0E !important; border-color:#7C3A12 !important; }
    .nt-orange-sub { color:#FDBA74 !important; }
    .nt-tip { background:#0F241C !important; border-color:#1F5140 !important; color:#A7F3D0 !important; }
  }
  [data-ogsc] .nt-ink { color:#F1F5F9 !important; }
  [data-ogsc] .nt-body { color:#CBD5E1 !important; }
</style></head>
<body class="body nt-page" style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="nt-page" style="background:${C.page}">
<tr><td align="center" style="padding:20px 10px 28px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td class="nt-brand" style="padding:0 4px 12px;text-align:center;font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:3px;color:${C.forest};text-transform:uppercase">
      Nature Tours <span style="color:${C.gold}">&#183;</span> La Fortuna
    </td></tr>
    <tr><td class="nt-card" style="background:${C.card};border-radius:24px;overflow:hidden">
      ${image ? `<img src="${image}" alt="${esc(imageAlt)}" width="560" style="display:block;width:100%;height:auto;border:0;border-radius:24px 24px 0 0">` : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:26px 26px 4px;font-family:${SANS}">
          ${kicker ? `<p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:${C.clay}">${esc(kicker)}</p>` : ""}
          ${inner}
        </td></tr>
      </table>
    </td></tr>
    <tr><td class="nt-muted" style="padding:22px 8px 0;text-align:center;font-family:${SANS};font-size:12px;line-height:1.7;color:${C.muted}">
      Nature Tours La Fortuna &#183; Arenal, Costa Rica<br>
      <a href="${SITE}" style="color:${C.muted};text-decoration:underline">naturetourslafortuna.com</a>
      &nbsp;&#183;&nbsp; <a href="https://wa.me/${WHATSAPP}" style="color:${C.muted};text-decoration:underline">WhatsApp +506 6182-4352</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

const h1 = (text, accent) =>
  `<h1 class="nt-ink" style="margin:0 0 12px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.15;color:${C.ink}">${esc(text)}${
    accent ? ` <em class="nt-accent" style="color:${C.clay};font-style:italic">${esc(accent)}</em>` : ""
  }</h1>`;
const p = (html, extra = "", cls = "nt-body") =>
  `<p class="${cls}" style="margin:0 0 12px;font-size:16px;line-height:1.6;color:${C.body};${extra}">${html}</p>`;
const button = (href, label, bg = C.forest) => `
  <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:8px auto 10px"><tr>
    <td style="background:${bg};border-radius:999px">
      <a href="${href}" target="_blank" style="display:inline-block;padding:15px 28px;font-family:${SANS};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:.2px">${esc(label)} &nbsp;&#8594;</a>
    </td></tr></table>`;
const signature = (sign, team) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="nt-rule" style="margin:20px 0 24px;border-top:1px solid ${C.rule}">
    <tr><td style="padding-top:16px;font-family:${SANS}">
      <p class="nt-body" style="margin:0 0 4px;font-size:15px;color:${C.body}">${esc(sign)}</p>
      <p class="nt-brand" style="margin:0;font-family:${SERIF};font-style:italic;font-size:22px;color:${C.forest}">${esc(team)}</p>
    </td></tr></table>`;

// ------------------------------------------------------------------- reseña
const T = {
  en: {
    subject: (n) => `${n ? `${n}, thank` : "Thank"} you for riding with us`,
    pre: "A quick review on Google would mean the world to our family.",
    hello: (n) => (n ? `Hi ${n},` : "Hi,"),
    title: "Thank you for riding", accent: "with us!",
    body: "We're a small family business in La Fortuna, and your review helps us a lot.",
    ask: "Would you leave us a review?",
    help: "Have a suggestion? Just reply to this email. We always want to keep improving in every way we can.",
    sign: "With gratitude,", team: "The Nature Tours family",
    photos: "Your tour photos are ready", photosNote: "See and download the photos from your ride. They're deleted in 3 days.", photosCta: "See my photos",
  },
  es: {
    subject: (n) => `${n ? `${n}, gracias` : "Gracias"} por cabalgar con nosotros`,
    pre: "Una reseña en Google significaría muchísimo para nuestra familia.",
    hello: (n) => (n ? `Hola ${n}:` : "Hola:"),
    title: "¡Gracias por cabalgar", accent: "con nosotros!",
    body: "Somos un pequeño negocio familiar en La Fortuna y tu reseña nos ayuda muchísimo.",
    ask: "¿Nos dejas tu reseña?",
    help: "¿Tienes alguna recomendación? Responde este correo: queremos seguir mejorando en todo lo posible.",
    sign: "Con gratitud,", team: "La familia de Nature Tours",
    photos: "Ya están las fotos de tu tour", photosNote: "Mira y descarga las fotos de tu cabalgata. Se borran en 3 días.", photosCta: "Ver mis fotos",
  },
};

export function reviewEmail({ name, tourId, lang, photosUrl = null }) {
  const t = T[lang === "es" ? "es" : "en"];
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  // Colores de la app (esmeralda + pizarra), igual que el recordatorio.
  const A = { em: "#059669", emDark: "#047857", emSoft: "#ECFDF5", emLine: "#A7F3D0", ink: "#0F172A", slate: "#64748B", amber: "#F59E0B" };
  const stars = `<p style="margin:0 0 10px;font-size:26px;line-height:1;letter-spacing:6px;color:${A.amber}">&#9733;&#9733;&#9733;&#9733;&#9733;</p>`;
  // Fotos del tour (si el guía subió): primero, es lo que más quieren ver.
  const photos = photosUrl ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-radius:22px;background:${A.emSoft};border:1px solid ${A.emLine}">
      <tr><td style="padding:20px 20px 14px;text-align:center">
        <p style="margin:0 0 4px;font-size:28px;line-height:1">&#128248;</p>
        <p style="margin:0 0 6px;font-family:${SANS};font-size:18px;font-weight:800;color:${A.ink}">${esc(t.photos)}</p>
        <p style="margin:0 0 6px;font-size:15px;line-height:1.5;color:${A.slate}">${esc(t.photosNote)}</p>
        ${button(photosUrl, t.photosCta, A.em)}
      </td></tr>
    </table>` : "";
  const inner = `
    ${p(esc(t.hello(first)), `color:${C.muted};margin-bottom:6px`, "nt-muted")}
    ${h1(t.title, t.accent)}
    ${photos}
    ${p(esc(t.body), "margin-bottom:18px")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border-radius:22px;background:${A.em};background-image:linear-gradient(135deg,${A.em},${A.emDark});box-shadow:0 10px 24px rgba(5,150,105,.25)">
      <tr><td style="padding:24px 22px 22px;text-align:center">
        ${stars}
        <p style="margin:0 0 18px;font-size:17px;line-height:1.55;color:#FFFFFF"><span class="gm-screen"><span class="gm-diff">${esc(t.ask)}</span></span></p>
        <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>
          ${[[REVIEW_URL, "google", "Google"], [TRIPADVISOR_URL, "tripadvisor", "Tripadvisor"]].map(([href, logo, name], i) => `
          <td style="padding:0 ${i ? 0 : 5}px 0 ${i ? 5 : 0}px">
            <a href="${href}" target="_blank" style="display:block;padding:12px 18px;border-radius:999px;border:1.5px solid rgba(255,255,255,.75);background:rgba(255,255,255,.14);font-family:${SANS};font-size:15px;font-weight:800;color:#FFFFFF;text-decoration:none;white-space:nowrap">
              <img src="${SITE}/app/email/${logo}-white.png" width="20" height="20" alt="" style="display:inline-block;vertical-align:middle;border:0;margin-right:7px"><span style="vertical-align:middle"><span class="gm-screen"><span class="gm-diff">${name}</span></span></span>
            </a>
          </td>`).join("")}
        </tr></table>
      </td></tr>
    </table>
    ${p(esc(t.help), `font-size:15px;color:${A.slate};margin-top:14px`, "nt-muted")}
    ${signature(t.sign, t.team)}`;
  const html = layout({
    preheader: t.pre,
    image: "",
    imageAlt: "",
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
    cta: "Message us",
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
    cta: "Escríbenos",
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
    `<td width="58" valign="top" style="width:58px;padding-right:14px"><table role="presentation" width="44" height="44" cellpadding="0" cellspacing="0" style="width:44px;height:44px;border-radius:14px;background:${bg}"><tr><td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;text-align:center;vertical-align:middle;font-size:0;line-height:0"><img src="${ICON(icon)}" width="24" height="24" alt="" style="display:block;margin:0 auto;width:24px;height:24px;border:0"></td></tr></table></td>`;
  const card = (cls, style, icon, iconBg, html) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="${cls}" style="margin:0 0 12px;border-radius:22px;${style}">
      <tr><td style="padding:18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${bubble(icon, iconBg)}<td valign="top">${html}</td></tr></table></td></tr>
    </table>`;
  const label = (txt, color) =>
    `<p style="margin:0 0 3px;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${color}">${esc(txt)}</p>`;
  const arriveTitle = es ? "Llega 15 minutos antes" : "Arrive 15 minutes early";
  const arriveSub = es ? "Así acomodamos a todos y salimos a tiempo." : "So we can get everyone settled and leave on time.";
  const inner = `
    ${p(esc(t.hello(first)), `color:${C.muted};margin-bottom:6px`, "nt-muted")}
    ${h1(t.title, t.accent)}
    <div style="height:6px;line-height:6px">&nbsp;</div>
    ${card("", `background:${A.em};background-image:linear-gradient(135deg,${A.em},${A.emDark});box-shadow:0 10px 24px rgba(5,150,105,.25)`, "clock", "rgba(255,255,255,.18)", `
      ${label(t.when, "#A7F3D0")}
      <p style="margin:0;font-family:${SERIF};font-size:38px;line-height:1.05;color:#FFFFFF"><span class="gm-screen"><span class="gm-diff">${esc(timeTxt)}</span></span></p>
      <p style="margin:4px 0 0;font-size:15px;color:#D1FAE5"><span class="gm-screen"><span class="gm-diff">${esc(cap(dayTxt))}</span></span></p>`)}
    <a href="${MAPS_URL}" target="_blank" style="display:block;text-decoration:none;color:inherit">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="nt-maps" style="margin:0 0 12px;border-radius:22px;background:#FFFFFF;border:1.5px solid ${A.emLine}">
      <tr><td style="padding:16px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        ${bubble("pin", A.em)}
        <td valign="middle">
          ${label(t.where, A.em)}
          <p class="nt-ink" style="margin:0;font-size:17px;font-weight:700;color:${A.ink}">Nature Tours La Fortuna</p>
          <p class="nt-maps-sub" style="margin:2px 0 0;font-size:13px;font-weight:600;color:${A.emDark}">${esc(t.map)}</p>
        </td>
        <td width="48" valign="middle" align="right" style="width:48px">
          <table role="presentation" width="44" height="44" cellpadding="0" cellspacing="0" align="right" style="width:44px;height:44px;border-radius:999px;background:${A.em};box-shadow:0 6px 14px rgba(5,150,105,.3)"><tr><td width="44" height="44" align="center" valign="middle" style="width:44px;height:44px;text-align:center;vertical-align:middle;font-size:0;line-height:0"><img src="${ICON("navigate-white")}" width="20" height="20" alt="${esc(t.map)}" style="display:block;margin:0 auto;width:20px;height:20px;border:0"></td></tr></table>
        </td>
      </tr></table></td></tr>
    </table>
    </a>
    ${balance > 0 ? card("nt-orange", `background:${A.orSoft};border:1.5px solid ${A.orLine}`, "cash", A.or, `
      ${label(t.balanceLabel, "#C2410C")}
      <p class="nt-ink" style="margin:0;font-family:${SERIF};font-size:32px;line-height:1.1;color:${A.ink}">${esc(money(balance))}</p>
      <p class="nt-orange-sub" style="margin:3px 0 0;font-size:14px;color:#9A3412">${esc(t.balanceNote)}</p>`) : ""}
    ${card("nt-slate", `background:#F8FAFC;border:1.5px solid ${A.line}`, "timer", A.emDark, `
      <p class="nt-ink" style="margin:2px 0 2px;font-size:16px;font-weight:700;color:${A.ink}">${esc(arriveTitle)}</p>
      <p class="nt-muted" style="margin:0;font-size:14px;line-height:1.5;color:${A.slate}">${esc(arriveSub)}</p>`)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0"><tr><td align="center">
      <p class="nt-muted" style="margin:0 0 10px;font-size:14px;color:${A.slate}">${esc(t.help)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>
        <td style="background:#25D366;border-radius:999px">
          <a href="https://wa.me/${WHATSAPP}" target="_blank" style="display:inline-block;padding:13px 26px 13px 20px;font-family:${SANS};font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none">
            <img src="${ICON("whatsapp")}" width="24" height="24" alt="" style="display:inline-block;vertical-align:middle;border:0;margin-right:8px"><span style="vertical-align:middle"><span class="gm-screen"><span class="gm-diff">${esc(t.cta)}</span></span></span>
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
// Reseña: a las 7:30 PM (hora CR) del día del tour, cuando ya están descansando
// en el hotel y el recuerdo está fresco. Tours que empiezan después de las 3 PM
// (p. ej. el de 6 PM) → al día siguiente 7:30 PM. Solo entre 7:30 y 9:30 PM, y
// hasta 2 días después (si el guía la marca tarde, sale esa misma noche).
// Solo a quien se marcó "llegó".
const NOW_CR = `(now() AT TIME ZONE 'America/Costa_Rica')`;
const REVIEW_DAY = `(b.tour_date + CASE WHEN b.start_time > time '15:00' THEN 1 ELSE 0 END)`;
const REVIEW_DUE = `b.arrived AND NOT b.no_show AND b.review_wanted AND b.review_requested_at IS NULL
  AND ${NOW_CR}::time BETWEEN time '19:30' AND time '21:30'
  AND ${NOW_CR}::date BETWEEN ${REVIEW_DAY} AND ${REVIEW_DAY} + 2`;

async function send(to, { subject, html }) {
  await transporter.sendMail({
    from: `"Nature Tours La Fortuna" <${process.env.EMAIL_USER}>`,
    to,
    replyTo: process.env.EMAIL_USER,
    subject,
    html,
  });
}

// ------------------------------------------------------- mensaje a las OTAs
export function otaReviewMessage({ name, lang, ref, photosUrl = null }) {
  const first = String(name || "").trim().split(/\s+/)[0] || "";
  if (lang === "es") {
    return {
      subject: `Gracias por cabalgar con nosotros${ref ? ` (${ref})` : ""}`,
      text: `Hola${first ? ` ${first}` : ""}:

¡Gracias por acompañarnos en Nature Tours La Fortuna!${photosUrl ? `

📸 Ya están las fotos de tu tour (se borran en 3 días): ${photosUrl}

` : " "}Te agradeceríamos mucho si nos dejas una reseña en la app. Y si tienes alguna recomendación, escríbenos por aquí en privado para seguir mejorando esta experiencia.

La familia de Nature Tours`,
    };
  }
  return {
    subject: `Thank you for riding with us${ref ? ` (${ref})` : ""}`,
    text: `Hi${first ? ` ${first}` : ""},

Thank you for joining us at Nature Tours La Fortuna!${photosUrl ? `

📸 Your tour photos are ready (deleted in 3 days): ${photosUrl}

` : " "}We'd really appreciate it if you could leave us a review in the app. And if you have any suggestions, feel free to message us here privately so we can keep improving this experience.

The Nature Tours family`,
  };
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
      `${WEB_BOOKINGS} AND ${REVIEW_DUE}`,
    )
  ).rows;
  for (const r of after) {
    try {
      const photosUrl = await albumLinkForBooking(r.id).catch(() => null);
      await send(r.email, reviewEmail({ name: r.name, tourId: r.tour_id, lang: r.tour_language, photosUrl }));
      await pool.query(`UPDATE bookings SET review_requested_at = now() WHERE id = $1`, [r.id]);
      reviews += 1;
    } catch (e) {
      console.error("[reseña] correo:", e.message);
    }
  }
  // Viator / GYG: mensaje de texto al correo de relevo (llega en su app).
  const otas = (
    await pool.query(
      `SELECT b.id, b.source, b.manual_name, b.tour_language, b.external_ref, b.ota_email
         FROM bookings b
        WHERE b.source IN ('viator','gyg') AND b.status <> 'cancelled' AND b.ota_email IS NOT NULL
          AND ${REVIEW_DUE}`,
    )
  ).rows;
  for (const r of otas) {
    try {
      // Sin link de fotos por ahora: Viator/GYG limitan los links externos (probar antes).
      const m = otaReviewMessage({ name: r.manual_name, lang: r.tour_language, ref: r.external_ref });
      await transporter.sendMail({ from: `"Nature Tours La Fortuna" <${process.env.EMAIL_USER}>`, to: r.ota_email, subject: m.subject, text: m.text });
      await pool.query(`UPDATE bookings SET review_requested_at = now() WHERE id = $1`, [r.id]);
      reviews += 1;
    } catch (e) {
      console.error("[reseña OTA] mensaje:", e.message);
    }
  }
  if (reminders || reviews) console.log(`[clientes] ${reminders} recordatorio(s), ${reviews} reseña(s)`);
  return { reminders, reviews };
}
