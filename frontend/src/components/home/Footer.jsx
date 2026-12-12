import { Link } from "react-router-dom";
import { FaHorse, FaWhatsapp, FaInstagram } from "react-icons/fa";
import { FiPhone, FiMapPin } from "react-icons/fi";
import { useLang } from "../../i18n/lang";
import { PATHS_BY_LANG, flowPath } from "../../seo/seoData";

const COPY = {
  en: { tagline: "A local family sharing our horses, trails and rivers with you since day one.", find: "Find us", book: "Book your ride", credit: "Designed & developed by" },
  es: { tagline: "Una familia local que comparte contigo sus caballos, senderos y ríos desde el primer día.", find: "Encuéntranos", book: "Reserva tu cabalgata", credit: "Diseño y desarrollo:" },
};

// Footer verde bosque; empieza con uno de nuestros caballos que se funde en el verde.
export default function Footer() {
  const lang = useLang();
  const c = COPY[lang];
  return (
    <>
      <footer className="relative bg-[#0f2e22] text-emerald-50">
        <CaballoPie />

        <div className="mx-auto max-w-6xl px-6 pb-8 pt-12 lg:px-8">
          <div className="grid grid-cols-1 gap-y-10 text-center sm:grid-cols-2 sm:gap-x-10 sm:text-left">
            {/* Marca */}
            <div className="flex flex-col items-center sm:items-start">
              <Link to={PATHS_BY_LANG[lang].home} className="flex items-center gap-3">
                <img
                  src="/logo.webp"
                  alt="Nature Tours La Fortuna logo - Horse tours Costa Rica"
                  className="h-14 w-14 rounded-full bg-white/5 ring-1 ring-white/10"
                />
                <span>
                  <span className="block text-xl font-bold text-white">Nature Tours</span>
                  <span className="block text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">La Fortuna</span>
                </span>
              </Link>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-emerald-100/70">
                {c.tagline}
              </p>
              <div className="mt-5 flex gap-2.5">
                <a
                  href="https://wa.me/50661824352"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                  className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:-translate-y-0.5 hover:bg-[#25D366]"
                >
                  <FaWhatsapp className="h-5 w-5" />
                </a>
                <a
                  href="https://www.instagram.com/nature_tours_la_fortuna/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white transition hover:-translate-y-0.5 hover:bg-pink-600"
                >
                  <FaInstagram className="h-5 w-5" />
                </a>
              </div>
            </div>

            <FooterCol title={c.find} className="sm:justify-self-end">
              <li className="flex items-start justify-center gap-2 text-sm text-emerald-100/75 sm:justify-start">
                <FiMapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                Chachagua, La Fortuna, Costa Rica
              </li>
              <li>
                <a
                  href="tel:+50681824352"
                  className="inline-flex items-center gap-2 text-sm text-emerald-100/75 transition hover:text-white"
                >
                  <FiPhone className="h-4 w-4 text-amber-300" />
                  +506 8182 4352
                </a>
              </li>
              <li className="pt-1">
                <Link
                  to={`${flowPath("checkout", lang)}?tourType=2`}
                  className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-4 py-2 text-sm font-bold text-[#0f2e22] transition hover:-translate-y-0.5 hover:bg-amber-200"
                >
                  <FaHorse className="h-4 w-4" />
                  {c.book}
                </Link>
              </li>
            </FooterCol>
          </div>


          <div className="mt-12 flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between">
            <p className="text-sm text-emerald-100/60">
              © {new Date().getFullYear()} Nature Tours La Fortuna.
            </p>
            <p className="text-xs text-emerald-100/50">
              {c.credit}{" "}
              <a
                href="https://matamoros.pages.dev/"
                target="_blank"
                rel="noopener"
                className="font-semibold text-emerald-100/80 underline-offset-2 transition hover:text-white hover:underline"
              >
                Josué Matamoros
              </a>{" "}
              · 1002matamoros@gmail.com
            </p>
          </div>
        </div>
      </footer>

    </>
  );
}

function FooterCol({ title, children, className = "" }) {
  return (
    <div className={className}>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">{title}</p>
      <ul className="mt-4 space-y-2.5">{children}</ul>
    </div>
  );
}

/**
 * El comienzo del footer: un caballo dibujado que arriba es del color de la
 * página y abajo se funde en el verde del footer (los colores de la imagen se
 * ajustaron a esos dos, así no hay costura). El caballo va al centro: a los
 * dos lados, el pasto de la foto en espejo, y el cuello se pierde en él a la
 * izquierda. Se recorta igual a los dos lados, nunca por abajo.
 */
function CaballoPie() {
  return (
    // Detrás, arriba el color de la página (el borde de arriba de la imagen se
    // funde con él) y abajo el del footer: sin rayita si el alto no es entero.
    <div className="bg-[linear-gradient(#FBF9F4_50%,#0f2e22_50%)]">
    <img
      src="/pie-caballo-1800.webp"
      srcSet="/pie-caballo-900.webp 1100w, /pie-caballo-1800.webp 2400w"
      sizes="100vw"
      width="2400"
      height="794"
      alt=""
      aria-hidden
      loading="lazy"
      decoding="async"
      className="pointer-events-none block w-full select-none object-cover"
      style={{
        // el alto sigue al ancho (2400 × 794, con aire arriba para las orejas): nunca se recorta abajo, donde se
        // funde con el verde; en el teléfono no baja de 220 px y se recorta a los lados
        height: "max(220px, calc(100vw * 794 / 2400))",
        objectPosition: "50% 100%",
        // el borde de arriba se funde con la página: no se nota dónde empieza
        maskImage: "linear-gradient(to bottom, transparent, #000 10%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 10%)",
      }}
    />
    </div>
  );
}
