import { useState } from "react";
import { Link } from "react-router-dom";
import { FaHorse, FaWhatsapp, FaInstagram } from "react-icons/fa";
import { GiHorseshoe } from "react-icons/gi";
import { FiPhone, FiMapPin } from "react-icons/fi";
import FAQModal from "../ui/FAQModal";
import { PATHS } from "../../seo/seoData";

const EXPLORE = [
  { label: "Home", to: "/" },
  { label: "Horseback Riding in La Fortuna", to: PATHS.horseback },
  { label: "La Fortuna Tours", to: PATHS.tours },
  { label: "Services", to: "/services" },
];
const FAMILY = [
  { label: "About Us", to: "/about" },
  { label: "Contact", to: "/contact" },
];

// Footer verde bosque: arriba un horizonte de colinas por donde camina un
// caballito; herraduras como separadores.
export default function Footer() {
  const [faqOpen, setFaqOpen] = useState(false);

  return (
    <>
      <footer className="relative mt-10 bg-[#0f2e22] text-emerald-50">
        {/* Colinas + caballito caminando */}
        <div className="pointer-events-none absolute inset-x-0 -top-[99px] h-[100px] overflow-hidden" aria-hidden>
          <svg viewBox="0 0 1440 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[60px] w-full">
            <path
              d="M0 60V38c80-14 160-22 260-16s170 22 280 20 190-26 300-28 200 18 300 22 180-6 300-14v58z"
              fill="#163d2e"
            />
            <path
              d="M0 60V46c120-10 220-12 340-6s200 14 320 12 220-18 340-18 260 14 440 10v16z"
              fill="#0f2e22"
            />
          </svg>
          <div className="nt-horse-walk absolute bottom-[22px] left-0">
            <FaHorse className="nt-horse-trot h-9 w-9 -scale-x-100 text-[#163d2e]" />
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-6 pb-8 pt-12 lg:px-8">
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 text-center sm:text-left lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
            {/* Marca */}
            <div className="col-span-2 flex flex-col items-center sm:items-start lg:col-span-1">
              <Link to="/" className="flex items-center gap-3">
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
                A local family sharing our horses, trails and rivers with you since day one.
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

            <FooterCol title="Explore">
              {EXPLORE.map((l) => (
                <FooterLink key={l.to} to={l.to}>{l.label}</FooterLink>
              ))}
            </FooterCol>

            <FooterCol title="Our family">
              {FAMILY.map((l) => (
                <FooterLink key={l.to} to={l.to}>{l.label}</FooterLink>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => setFaqOpen(true)}
                  className="text-sm text-emerald-100/75 transition hover:text-white"
                >
                  FAQ
                </button>
              </li>
            </FooterCol>

            <FooterCol title="Find us" className="col-span-2 sm:col-span-1">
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
                  to={`${"/checkout"}?tourType=2`}
                  className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-4 py-2 text-sm font-bold text-[#0f2e22] transition hover:-translate-y-0.5 hover:bg-amber-200"
                >
                  <FaHorse className="h-4 w-4" />
                  Book your ride
                </Link>
              </li>
            </FooterCol>
          </div>

          {/* Separador con herraduras */}
          <div className="my-8 flex items-center gap-4" aria-hidden>
            <span className="h-px flex-1 bg-white/10" />
            <GiHorseshoe className="h-4 w-4 text-amber-300/60" />
            <GiHorseshoe className="h-5 w-5 rotate-180 text-amber-300/80" />
            <GiHorseshoe className="h-4 w-4 text-amber-300/60" />
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between">
            <p className="text-sm text-emerald-100/60">
              © {new Date().getFullYear()} Nature Tours La Fortuna.
            </p>
            <p className="text-xs text-emerald-100/50">
              Designed & developed by{" "}
              <a href="mailto:1002matamoros@gmail.com" className="font-semibold text-emerald-100/80 transition hover:text-white">
                Josué Matamoros
              </a>{" "}
              · 1002matamoros@gmail.com
            </p>
          </div>
        </div>
      </footer>

      <FAQModal isOpen={faqOpen} onClose={() => setFaqOpen(false)} />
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

function FooterLink({ to, children }) {
  return (
    <li>
      <Link to={to} className="text-sm text-emerald-100/75 transition hover:text-white">
        {children}
      </Link>
    </li>
  );
}
