// Idioma del sitio público: sale de la URL (/es/... = español), no de una
// librería ni del navegador. Así cada idioma tiene sus propias URLs, que es
// lo que Google necesita para indexar las dos versiones.
import { useLocation } from "react-router-dom";
import { PATHS_BY_LANG } from "../seo/seoData";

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

// Aún no hay checkout en español: las reservas siguen en /checkout.
export const BOOK_URL = "/checkout?tourType=2";
