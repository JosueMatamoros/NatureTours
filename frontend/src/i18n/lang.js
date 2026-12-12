// Idioma del sitio público: sale de la URL (/es/... = español), no de una
// librería ni del navegador. Así cada idioma tiene sus propias URLs, que es
// lo que Google necesita para indexar las dos versiones.
import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { PATHS_BY_LANG, flowPath } from "../seo/seoData";

export const langOf = (pathname = "") => (/^\/es(\/|$)/.test(pathname) ? "es" : "en");

export function useLang() {
  return langOf(useLocation().pathname);
}

/** El texto del idioma actual: useCopy({ en: {...}, es: {...} }). */
export function useCopy(copy) {
  return copy[useLang()];
}

/** Rutas del idioma actual: paths.about → "/about" o "/es/nosotros". */
export function usePaths() {
  return PATHS_BY_LANG[useLang()];
}

/** Rutas de reserva/pago del idioma actual: flow("payment", id). */
export function useFlow() {
  const lang = useLang();
  return (name, id) => flowPath(name, lang, id);
}

/** Reservar la cabalgata, en el idioma actual. */
export function useBookUrl(tourType = 2) {
  return `${flowPath("checkout", useLang())}?tourType=${tourType}`;
}

/** Pone <html lang> en páginas que no usan useSEO (pago, reserva exitosa…). */
export function useDocumentLang() {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return lang;
}

/** Formato de fecha/número del idioma: "en-US" o "es-CR". */
export const localeOf = (lang) => (lang === "es" ? "es-CR" : "en-US");
