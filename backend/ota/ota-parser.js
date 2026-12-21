// Parser de correos de OTAs (GetYourGuide y Viator) → estructura de reserva.
// Devuelve null si el correo no es una reserva/cancelación reconocible
// (reviews, cambios de términos, etc. se ignoran).

const MONTHS_EN = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const MONTHS_ES = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10,
  noviembre: 11, diciembre: 12,
};

const pad = (n) => String(n).padStart(2, "0");

// Comisión de GetYourGuide: el correo trae lo que pagó el cliente y GYG se
// queda con el 30 % (verificado con la factura de octubre 2026: 11 adultos ×
// $70 = $770 → pagaron $539). Viator ya manda el neto ("Net Rate").
export const GYG_COMMISSION = 0.3;

// "170.80", "1,170.80" (EE.UU.) o "140,00", "1.050,00" (europeo) → número.
export function parseMoney(raw) {
  if (!raw) return null;
  let s = String(raw).replace(/[^\d.,]/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) {
    // coma decimal: los puntos son de miles
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function normTime(h, m) {
  return `${pad(Number(h))}:${pad(Number(m))}`;
}

function tourIdFromName(name = "") {
  const n = name.toLowerCase();
  // Primero caballo: en GYG la cabalgata de las 6 pm se llama "cabalgata nocturna"
  // (y antes caía como Night Walk por el "nocturn").
  if (/cabalgat|caball|horse|riding|\bride\b/.test(n)) return 2;
  if (n.includes("night") || n.includes("walk") || n.includes("nocturn") || n.includes("caminata")) return 1;
  return 2; // Horseback / caballo (por defecto)
}

// "2 Adults", "2 x Adults (Edad...)", "1 x Children", "1 Infant"...
function parseParticipants(text) {
  let adults = 0, children = 0, babies = 0;
  const re = /(\d+)\s*(?:x\s*)?(adults?|adultos?|children|child|ni[nñ]os?|infants?|beb[eé]s?)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const n = Number(m[1]);
    const type = m[2].toLowerCase();
    if (/adult|adulto/.test(type)) adults += n;
    else if (/child|ni[nñ]o/.test(type)) children += n;
    else babies += n;
  }
  return { adults, children, babies };
}

function cleanPhone(raw) {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d+]/g, "");
  return cleaned.length >= 6 ? cleaned : null;
}

// Los correos de GetYourGuide son HTML puro (sin parte text/plain). Si llega
// HTML, lo pasamos a texto plano para poder parsearlo igual que Viator.
function htmlToText(s) {
  if (!s || !/<[a-z!/][^>]*>/i.test(s)) return s; // no parece HTML
  return s
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/[ \t\r\n ]+/g, " ")
    .trim();
}

export function detectProvider(from = "") {
  const f = from.toLowerCase();
  if (f.includes("getyourguide")) return "gyg";
  if (f.includes("viator")) return "viator";
  return null;
}

// ─── Viator ─────────────────────────────────────────────────────────────────
function parseViator({ from, subject, body }) {
  const text = body || "";
  // "Canceled" (EE.UU., una L) o "Cancelled"; también por el encabezado del cuerpo.
  const isCancel =
    /chargebacks@viator\.com/i.test(from) ||
    /cancel+ed|cancellation/i.test(subject) ||
    /Booking\s+Cancel+ed/i.test(text);

  const ref =
    (text.match(/Booking Reference:\s*#?(BR-\d+)/i) || [])[1] ||
    (subject.match(/(BR-\d+)/i) || [])[1] ||
    null;
  if (!ref) return null;

  if (isCancel) {
    return { provider: "viator", kind: "cancellation", externalRef: ref };
  }

  const dateM = text.match(/Travel Date:\s*[A-Za-z]{3,},?\s*([A-Za-z]{3,})\s+(\d{1,2}),?\s*(\d{4})/i);

  // Cambio de reserva ("Amended Booking"): no trae "Tour Grade Code" ni
  // "Travelers"; trae la lista de cambios ("Tour grade changed from … (TG1~08:00)
  // to … (TG1~12:00)", "Traveller X has been removed/added…"). La fecha del
  // detalle ya es la nueva.
  if (/Amended Booking/i.test(subject) || /Booking Amended/i.test(text)) {
    const month = dateM ? MONTHS_EN[dateM[1].slice(0, 3).toLowerCase()] : null;
    const gradeM = text.match(/Tour grade changed from[\s\S]*?\(TG\d+~\d{1,2}:\d{2}\)\s*to[\s\S]*?\(TG\d+~(\d{1,2}):(\d{2})\)/i);
    const changes = [...text.matchAll(/(?:Tour grade|Travel date|Travell?er)\b[^|]*?(?:changed|removed|added)[^|]*?(?:\.(?=\s|$)|\|)/gi)]
      .map((m) => m[0].replace(/[|\s]+/g, " ").trim());
    return {
      provider: "viator",
      kind: "amendment",
      externalRef: ref,
      date: month ? `${dateM[3]}-${pad(month)}-${pad(dateM[2])}` : null,
      time: gradeM ? normTime(gradeM[1], gradeM[2]) : null,
      removed: (text.match(/Travell?er\s+.+?\s+has been removed/gi) || []).length,
      added: (text.match(/Travell?er\s+.+?\s+has been added/gi) || []).length,
      changes,
    };
  }
  const timeM =
    text.match(/Tour Grade Code:\s*TG\d+~(\d{1,2}:\d{2})/i) ||
    text.match(/Tour Grade:[^|]*?(\d{1,2}:\d{2})/i);
  // Acotados con .+? + el siguiente rótulo, para no capturar de más cuando el
  // texto viene del HTML colapsado (sin saltos de línea ni pipes).
  const nameM = text.match(/Lead Traveler Name:\s*(.+?)\s*(?:Traveler Names:|Travelers:|Product Code:|Tour Grade)/i);
  const travM = text.match(/Travelers:\s*(.+?)\s*(?:Product Code:|Tour Grade|Tour Language|Location:)/i);
  const phoneM = text.match(/Phone:\s*(?:\(Alternate Phone\))?\s*([A-Za-z]{0,3}[+\d][\d()\s+-]{5,20})/i);
  const tourM = text.match(/Tour Name:\s*(.+?)\s*(?:Travel Date:|Booking Reference:)/i);
  // "Net Rate: USD $170.80" = lo que Viator le paga al negocio.
  const netM = text.match(/Net Rate:\s*(?:[A-Z]{3})?\s*\$?\s*([\d.,]+)/i);
  const net = parseMoney(netM ? netM[1] : null);

  if (!dateM || !timeM) return null;
  const month = MONTHS_EN[dateM[1].slice(0, 3).toLowerCase()];
  if (!month) return null;
  const date = `${dateM[3]}-${pad(month)}-${pad(dateM[2])}`;
  const [h, m] = timeM[1].split(":");
  const pax = parseParticipants(travM ? travM[1] : "");
  if (pax.adults + pax.children < 1) pax.adults = 1;

  return {
    provider: "viator",
    kind: "confirmation",
    externalRef: ref,
    tourName: tourM ? tourM[1].trim() : "Viator",
    tourId: tourIdFromName(tourM ? tourM[1] : ""),
    date,
    time: normTime(h, m),
    name: nameM ? nameM[1].replace(/[\s|]+$/, "").trim() : "Cliente Viator",
    phone: cleanPhone(phoneM ? phoneM[1] : ""),
    email: (text.match(/[\w.+-]+@expmessaging\.tripadvisor\.com/i) || [null])[0],
    gross: null,
    net,
    ...pax,
  };
}

// ─── GetYourGuide ────────────────────────────────────────────────────────────
function parseGyg({ subject, body }) {
  const text = body || "";
  const isCancel = /cancelaci[oó]n|cancelad|cancel+ed|cancellation/i.test(subject);

  const ref =
    (text.match(/N[uú]mero de referencia\s*(GYG[A-Z0-9]+)/i) || [])[1] ||
    (subject.match(/(GYG[A-Z0-9]+)/i) || [])[1] ||
    null;
  if (!ref) return null;

  if (isCancel) {
    return { provider: "gyg", kind: "cancellation", externalRef: ref };
  }

  // Cambio de reserva ("Cambio en los detalles de la reserva"): lo que cambió
  // viene marcado con "Nuevo", primero el valor nuevo y después el viejo:
  //   "Fecha Nuevo 26 de diciembre de 2026 a las 8:00 25 de diciembre de 2026 a las 12:00"
  //   "Número de participantes Nuevo 6 8"
  if (/Cambio en los detalles|Booking detail change/i.test(subject) || /reserva se ha modificado/i.test(text)) {
    const fM = text.match(/Fecha\s+Nuevo\s+(\d{1,2})\s+de\s+([A-Za-zé]+)\s+de\s+(\d{4})\s+a las\s+(\d{1,2}):(\d{2})/i);
    const pM = text.match(/N[uú]mero de participantes\s+Nuevo\s+(\d+)\s+(\d+)/i);
    const month = fM ? MONTHS_ES[fM[2].toLowerCase()] : null;
    const changes = [
      ...(text.match(/Fecha\s+Nuevo\s+.+?a las\s+\d{1,2}:\d{2}\s+.+?a las\s+\d{1,2}:\d{2}/i) || []),
      ...(pM ? [pM[0]] : []),
    ].map((s) => s.replace(/\s+/g, " ").trim());
    const delta = pM ? Number(pM[1]) - Number(pM[2]) : 0;
    return {
      provider: "gyg",
      kind: "amendment",
      externalRef: ref,
      date: month ? `${fM[3]}-${pad(month)}-${pad(fM[1])}` : null,
      time: month ? normTime(fM[4], fM[5]) : null,
      removed: Math.max(-delta, 0),
      added: Math.max(delta, 0),
      changes,
    };
  }

  // GYG manda la fecha en dos formatos según el idioma del cliente:
  //   Español: "Fecha 11 de septiembre de 2026, 8:00"
  //   Inglés:  "Fecha September 11, 2026 3:00 PM"
  let date, time;
  const esM = text.match(/Fecha\s*(\d{1,2})\s+de\s+([A-Za-zé]+)\s+de\s+(\d{4}),?\s*(\d{1,2}):(\d{2})/i);
  if (esM) {
    const month = MONTHS_ES[esM[2].toLowerCase()];
    if (!month) return null;
    date = `${esM[3]}-${pad(month)}-${pad(esM[1])}`;
    time = normTime(esM[4], esM[5]);
  } else {
    const enM = text.match(/Fecha\s*([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!enM) return null;
    const month = MONTHS_EN[enM[1].slice(0, 3).toLowerCase()];
    if (!month) return null;
    let h = Number(enM[4]);
    const ampm = (enM[6] || "").toUpperCase();
    if (ampm === "PM" && h < 12) h += 12;
    if (ampm === "AM" && h === 12) h = 0;
    date = `${enM[3]}-${pad(month)}-${pad(enM[2])}`;
    time = normTime(h, enM[5]);
  }

  const partM = text.match(/N[uú]mero de participantes\s*(.+?)\s*(?:Cliente principal|Idioma)/i);
  const pax = parseParticipants(partM ? partM[1] : text);
  if (pax.adults + pax.children < 1) pax.adults = 1;

  const nameM = text.match(/Cliente principal\s*(.+?)\s+(?:customer-|[\w.+-]+@)/is);
  const phoneM = text.match(/Tel[eé]fono:\s*(\+?[\d\s()-]+)/i);
  // Acotado hasta "Número de referencia": el HTML colapsado no trae saltos de línea.
  const tourM = text.match(
    /(?:reserva de última hora:|Se ha reservado tu producto)\s*(.+?)\s*(?:N[uú]mero de referencia|\||\n)/i,
  );
  const tourName = tourM ? tourM[1].trim() : "GetYourGuide";
  // "Precio 140,00 $" = lo que pagó el cliente; al negocio le queda el 70 %.
  const priceM = text.match(/Precio\s*(?:US\$|USD|\$)?\s*([\d.,]+)/i);
  const gross = parseMoney(priceM ? priceM[1] : null);
  const net = gross != null ? Math.round(gross * (1 - GYG_COMMISSION) * 100) / 100 : null;

  return {
    provider: "gyg",
    kind: "confirmation",
    externalRef: ref,
    tourName,
    tourId: tourIdFromName(tourName),
    date,
    time,
    name: nameM ? nameM[1].trim() : "Cliente GetYourGuide",
    phone: cleanPhone(phoneM ? phoneM[1] : ""),
    email: (text.match(/customer-[\w-]+@reply\.getyourguide\.com/i) || [null])[0],
    gross,
    net,
    ...pax,
  };
}

export function parseOtaEmail({ from = "", subject = "", body = "" }) {
  const provider = detectProvider(from);
  const text = htmlToText(body); // funciona con HTML (GYG) o texto plano (Viator)
  try {
    if (provider === "viator") return parseViator({ from, subject, body: text });
    if (provider === "gyg") return parseGyg({ subject, body: text });
  } catch {
    return null;
  }
  return null;
}
