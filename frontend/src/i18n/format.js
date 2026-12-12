// Fechas, horas y personas con el formato de cada idioma (pago, reserva
// exitosa, links). Inglés: "Saturday, December 13, 2026 · 8:00 AM".
// Español: "sábado, 13 de diciembre de 2026 · 8:00 a. m.".
import { localeOf } from "./lang";

/** "2026-12-13" → fecha larga con día de la semana. */
export function formatDateLong(ymd, lang = "en", opts = {}) {
  if (!ymd) return "";
  const [y, m, d] = String(ymd).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString(localeOf(lang), {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    ...opts,
  });
}

/** "15:00" → "3:00 PM" / "3:00 p. m."; mediodía → "12:00 MD" / "12:00 m.". */
export function formatTime(hm, lang = "en") {
  if (!hm) return "";
  const [h, m] = String(hm).split(":").map(Number);
  const mm = String(m || 0).padStart(2, "0");
  if (h === 12 && !m) return lang === "es" ? "12:00 m." : "12:00 MD";
  const h12 = ((h + 11) % 12) + 1;
  if (lang === "es") return `${h12}:${mm} ${h >= 12 ? "p. m." : "a. m."}`;
  return `${h12}:${mm} ${h >= 12 ? "PM" : "AM"}`;
}

const WORDS = {
  en: { adult: ["adult", "adults"], child: ["child", "children"], baby: ["baby", "babies"], guest: ["guest", "guests"] },
  es: { adult: ["adulto", "adultos"], child: ["niño", "niños"], baby: ["bebé", "bebés"], guest: ["persona", "personas"] },
};

/** plural(3, "adult", "es") → "3 adultos" */
export function plural(n, word, lang = "en") {
  const [one, many] = (WORDS[lang] ?? WORDS.en)[word];
  return `${n} ${Number(n) === 1 ? one : many}`;
}

/** { adults: 2, children: 1, babies: 0 } → "2 adults · 1 child" */
export function guestsText({ adults = 0, children = 0, babies = 0 }, lang = "en") {
  const parts = [plural(adults, "adult", lang)];
  if (children > 0) parts.push(plural(children, "child", lang));
  if (babies > 0) parts.push(plural(babies, "baby", lang));
  return parts.join(" · ");
}
