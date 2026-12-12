// Selector de idioma EN / ES. Cada opción es un enlace de verdad a la misma
// página en el otro idioma (Google también lo sigue). La píldora se desliza
// con un resorte y se estira un poco en el camino; al cambiar, la página se
// queda en el mismo lugar del scroll.
import { Link, useLocation } from "react-router-dom";
import { motion as Motion, useReducedMotion } from "framer-motion";
import { alternatePath } from "../../seo/seoData";
import { langOf } from "../../i18n/lang";

const OPTIONS = [
  { lang: "en", label: "EN", name: "English" },
  { lang: "es", label: "ES", name: "Español" },
];

export default function LanguageToggle({ dark = false, className = "" }) {
  const { pathname, search, hash, state } = useLocation();
  const still = useReducedMotion();
  const current = langOf(pathname);
  const other = alternatePath(pathname, current === "es" ? "en" : "es");
  if (!other) return null; // página sin versión en el otro idioma

  const idx = OPTIONS.findIndex((o) => o.lang === current);
  // La página nueva se monta de cero: si se llegó tocando el selector, la
  // píldora arranca del lado del idioma anterior y se desliza al nuevo.
  const switched = Boolean(state?.keepScroll) && !still;

  return (
    <nav
      aria-label={current === "es" ? "Idioma" : "Language"}
      className={[
        "relative grid h-8 w-[4.25rem] min-[360px]:h-9 min-[360px]:w-[5.5rem] shrink-0 grid-cols-2 rounded-full p-1",
        dark ? "bg-white/10 ring-1 ring-white/15" : "bg-gray-100 ring-1 ring-gray-200",
        className,
      ].join(" ")}
    >
      <Motion.span
        aria-hidden
        className={[
          "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full",
          dark ? "bg-emerald-400 shadow-[0_2px_10px_rgba(52,211,153,0.45)]" : "bg-white shadow-[0_2px_8px_rgba(0,0,0,0.12)]",
        ].join(" ")}
        initial={{ x: `${(switched ? 1 - idx : idx) * 100}%`, scaleX: 1 }}
        animate={{ x: `${idx * 100}%`, scaleX: switched ? [1, 1.35, 1] : 1 }}
        transition={{
          x: { type: "spring", stiffness: 420, damping: 30 },
          scaleX: { duration: 0.38, times: [0, 0.45, 1] },
        }}
        style={{ originX: idx === 0 ? 1 : 0 }}
      />
      {OPTIONS.map((o) => {
        const active = o.lang === current;
        const to = active ? pathname : alternatePath(pathname, o.lang);
        return (
          <Link
            key={o.lang}
            to={`${to}${search}${hash}`}
            hrefLang={o.lang}
            lang={o.lang}
            state={{ keepScroll: true }}
            preventScrollReset
            aria-current={active ? "true" : undefined}
            title={o.name}
            onClick={(e) => active && e.preventDefault()}
            className={[
              "relative z-10 grid place-items-center rounded-full text-[11px] min-[360px]:text-xs font-bold tracking-wide min-[360px]:tracking-wider transition-colors duration-300",
              "focus-visible:outline-2 focus-visible:outline-offset-2",
              dark
                ? active ? "text-black" : "text-white/60 hover:text-white focus-visible:outline-emerald-300"
                : active ? "text-emerald-800" : "text-gray-500 hover:text-gray-900 focus-visible:outline-emerald-600",
            ].join(" ")}
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}
