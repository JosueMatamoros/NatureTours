import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation } from "react-router-dom";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { HiOutlineLocationMarker } from "react-icons/hi";
import { FiArrowRight } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import { PATHS_BY_LANG } from "../../seo/seoData";
import { useLang } from "../../i18n/lang";
import LanguageToggle from "./LanguageToggle";
import { lockScroll } from "../../utils/scrollLock";

// `detail` is the gray line under each row of the phone menu.
const linksFor = (lang) => {
  const P = PATHS_BY_LANG[lang];
  const home = P.home;
  return lang === "es"
    ? [
        { label: "Inicio",     to: home,        detail: "Nuestra finca familiar en Chachagua" },
        { label: "Cabalgata",  to: P.horseback, detail: "Dos horas de bosque, fincas y ríos" },
        { label: "Nosotros",   to: P.about,     detail: "La familia local detrás de los caballos" },
        { label: "Servicios",  to: P.services,  detail: "Hospedaje y transporte de nuestros socios" },
        { label: "Contacto",   to: P.contact,   detail: "WhatsApp, teléfono o correo" },
        { label: "Ubicación",  to: `${home}#location`, detail: "Cómo llegar, cerca de La Fortuna", isLocation: true },
      ]
    : [
        { label: "Home",     to: home,        detail: "Our family farm in Chachagua" },
        { label: "Horseback Riding", to: P.horseback, detail: "Two hours of forest, farms and rivers" },
        { label: "About Us", to: P.about,     detail: "The local family behind the horses" },
        { label: "Services", to: P.services,  detail: "Stays and transport from our partners" },
        { label: "Contact",  to: P.contact,   detail: "WhatsApp, phone or email" },
        { label: "Location", to: "/#location", detail: "How to find us near La Fortuna", isLocation: true },
      ];
};

const UI = {
  en: { book: "Book Now", bookRide: "Book Your Ride", open: "Open menu", close: "Close menu", menu: "Menu" },
  es: { book: "Reservar", bookRide: "Reserva tu cabalgata", open: "Abrir menú", close: "Cerrar menú", menu: "Menú" },
};

export default function Navbar({ variant = "overlay" }) {
  const [open, setOpen]       = useState(false);
  const [visible, setVisible] = useState(true);
  const lastY = useRef(0);
  const isOverlay = variant === "overlay";
  const location  = useLocation();
  const still     = useReducedMotion();
  const lang      = useLang();
  const LINKS     = linksFor(lang);
  const ui        = UI[lang];
  const P         = PATHS_BY_LANG[lang];
  /** While the menu is open (and right after closing it) page scroll events are ignored. */
  const quietUntil = useRef(0);

  // Auto-hide: visible at top, hide on scroll down, show on scroll up
  useEffect(() => {
    const handler = () => {
      const y = window.scrollY;
      if (Date.now() < quietUntil.current) { lastY.current = y; return; }
      if (y < 80) {
        setVisible(true);
      } else if (y > lastY.current + 8) {
        setVisible(false);
        setOpen(false);
      } else if (y < lastY.current - 8) {
        setVisible(true);
      }
      lastY.current = y;
    };
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  // Anchor scroll
  useEffect(() => {
    if (!location.hash) return;
    const el = document.querySelector(location.hash);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth" }), 100);
  }, [location]);

  // Phone menu open: the page behind doesn't move, Esc closes it.
  useEffect(() => {
    if (!open) return;
    quietUntil.current = Infinity;
    const release = lockScroll();
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      release();
      // Restoring the scroll fires a scroll event: don't let it hide the bar.
      quietUntil.current = Date.now() + 200;
    };
  }, [open]);

  // Close on resize (the menu is for < lg)
  useEffect(() => {
    const onResize = () => { if (window.innerWidth >= 1024) setOpen(false); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleLinkClick = (e, to) => {
    if (to.includes("#")) {
      const [path, hash] = to.split("#");
      if (location.pathname.replace(/\/+$/, "") === ((path || "/").replace(/\/+$/, ""))) {
        e.preventDefault();
        document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
      }
    }
    setOpen(false);
  };

  return (
    <>
    <Motion.header
      className="z-50 fixed inset-x-0 top-0"
      animate={{ y: visible || open ? 0 : "-110%" }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* ── NAV BAR ─────────────────────────────────── */}
      <div className="mx-auto w-[min(1100px,94%)] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Motion.nav
          className={[
            "flex items-center justify-between gap-4 rounded-2xl border px-4 h-16 backdrop-blur-xl",
            isOverlay
              ? "border-white/8 shadow-[0_8px_40px_rgba(0,0,0,0.4)]"
              : "border-gray-200 shadow-[0_4px_24px_rgba(0,0,0,0.08)]",
          ].join(" ")}
          style={{ backgroundColor: isOverlay ? "rgba(7,16,9,0.82)" : "rgba(255,255,255,0.95)" }}
        >

          {/* Brand */}
          <Link to={P.home} className="flex items-center gap-2 min-[360px]:gap-2.5 shrink-0">
            <img
              src="/logo.webp"
              alt="Nature Tours La Fortuna"
              className="h-9 w-9 min-[360px]:h-11 min-[360px]:w-11"
            />
            <span
              className={["text-sm min-[360px]:text-base font-600 leading-tight", isOverlay ? "text-white/90" : "text-gray-900"].join(" ")}
              style={{ fontFamily: "'Montserrat', sans-serif", letterSpacing: "-0.01em" }}
            >
              Nature Tours
              <span className={["block text-[10px] font-400 tracking-widest uppercase", isOverlay ? "text-emerald-400/80" : "text-emerald-600"].join(" ")}>
                La Fortuna
              </span>
            </span>
          </Link>

          {/* Desktop links */}
          <div className="hidden lg:flex flex-1 min-w-0 justify-center items-center gap-0.5 xl:gap-1 whitespace-nowrap">
            {LINKS.map((item) => {
              const isLocation = item.isLocation;

              if (isLocation) {
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={(e) => handleLinkClick(e, item.to)}
                    className={"hidden xl:inline-flex " + (isOverlay
                      ? "items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-sm font-500 text-emerald-300 transition-colors duration-200 hover:bg-emerald-500/20 hover:text-emerald-200"
                      : "items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-50 px-3.5 py-1.5 text-sm font-500 text-emerald-700 transition-colors duration-200 hover:bg-emerald-100 hover:text-emerald-800")
                    }
                    style={{ fontFamily: "'Montserrat', sans-serif" }}
                  >
                    <HiOutlineLocationMarker className="h-3.5 w-3.5 shrink-0" />
                    {item.label}
                  </NavLink>
                );
              }

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={(e) => handleLinkClick(e, item.to)}
                  className={({ isActive }) => [
                    "relative whitespace-nowrap px-2.5 xl:px-3.5 py-2 text-sm rounded-xl transition-colors duration-200",
                    isOverlay
                      ? isActive ? "text-white" : "text-white/60 hover:text-white"
                      : isActive ? "text-gray-900" : "text-gray-500 hover:text-gray-900",
                  ].join(" ")}
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  {({ isActive }) => (
                    <>
                      {item.label}
                      {isActive && (
                        <Motion.span
                          layoutId="navUnderline"
                          className={["absolute bottom-1 left-3 right-3 h-0.5 rounded-full", isOverlay ? "bg-emerald-400" : "bg-emerald-600"].join(" ")}
                          transition={{ type: "spring", bounce: 0.25, duration: 0.4 }}
                        />
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>

          {/* Right actions */}
          <div className="flex shrink-0 items-center gap-2">
            <LanguageToggle dark={isOverlay} />

            {/* CTA */}
            <Motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} className="hidden lg:block">
              <NavLink
                to={P.tours}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2 text-sm font-700 text-black shadow-md shadow-emerald-500/30 hover:bg-emerald-400 transition-colors"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
              >
                {ui.book}
                <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none">
                  <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </NavLink>
            </Motion.div>

            {/* Hamburger */}
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? ui.close : ui.open}
              aria-expanded={open}
              aria-controls="phone-menu"
              className={["lg:hidden h-10 w-10 rounded-xl border flex items-center justify-center transition-colors",
                isOverlay
                  ? "bg-white/8 hover:bg-white/14 border-white/10 text-white/80"
                  : "bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-600"
              ].join(" ")}
            >
              <Motion.div animate={open ? "open" : "closed"} className="flex flex-col gap-1.5">
                {[0, 1, 2].map((i) => (
                  <Motion.span
                    key={i}
                    className="block h-px w-5 bg-current rounded-full origin-center"
                    variants={{
                      open: {
                        rotate: i === 0 ? 45 : i === 2 ? -45 : 0,
                        y:      i === 0 ? 8  : i === 2 ? -8  : 0,
                        opacity: i === 1 ? 0 : 1,
                      },
                      closed: { rotate: 0, y: 0, opacity: 1 },
                    }}
                    transition={{ duration: 0.25 }}
                  />
                ))}
              </Motion.div>
            </button>
          </div>
        </Motion.nav>

      </div>
    </Motion.header>

    {/* ── PHONE MENU ──────────────────────────────────
        A full panel under the bar (the bar stays on top with its ✕). It opens
        from the menu button as a growing circle and leaves faster. Rendered in
        <body>: the header moves (auto-hide), and a fixed panel inside it would
        be stuck to the header's box. */}
    {typeof document !== "undefined" && createPortal(
      <AnimatePresence>
        {open && (
          <Motion.div
            key="phone-menu"
            id="phone-menu"
            initial={still ? { opacity: 0 } : { clipPath: "circle(0px at calc(100% - 44px) 44px)" }}
            animate={still
              ? { opacity: 1, transition: { duration: 0.15 } }
              : { clipPath: "circle(1600px at calc(100% - 44px) 44px)", transition: { duration: 0.6, ease: [0.65, 0, 0.35, 1] } }}
            exit={still
              ? { opacity: 0, transition: { duration: 0.1 } }
              : { clipPath: "circle(0px at calc(100% - 44px) 44px)", transition: { duration: 0.35, ease: [0.4, 0, 0.6, 1] } }}
            className="fixed inset-0 z-40 flex flex-col bg-[#FAF8F2] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[calc(6rem+env(safe-area-inset-top))] text-emerald-950 lg:hidden"
          >
            <nav aria-label={ui.menu} className="-mx-1 mb-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
              <ol>
                {LINKS.map((item, i) => {
                  // «Location» is a section of Home: it's never the current page.
                  const current = !item.to.includes("#") && location.pathname.replace(/\/+$/, "") === item.to.replace(/\/+$/, "");
                  return (
                    <Motion.li
                      key={item.to}
                      initial={still ? false : { opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0, transition: { type: "spring", duration: 0.5, bounce: 0.15, delay: 0.16 + i * 0.05 } }}
                    >
                      <Link
                        to={item.to}
                        onClick={(e) => handleLinkClick(e, item.to)}
                        aria-current={current ? "page" : undefined}
                        className="group flex items-center gap-4 border-b border-emerald-900/10 py-3"
                      >
                        <span className={`w-5 font-mono text-xs ${current ? "text-emerald-600" : "text-emerald-900/40"}`}>0{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className={`flex items-center gap-2 text-[1.6rem] font-bold leading-tight tracking-tight ${current ? "text-emerald-700" : "text-emerald-950"}`}>
                            {item.label}
                          </span>
                          <span className="block text-sm text-gray-500 [@media(max-height:700px)]:hidden">{item.detail}</span>
                        </span>
                        <FiArrowRight className="h-5 w-5 shrink-0 text-emerald-700/70 transition-transform duration-200 group-active:translate-x-1 motion-reduce:transition-none" aria-hidden />
                      </Link>
                    </Motion.li>
                  );
                })}
              </ol>
            </nav>

            <Motion.div
              initial={still ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0, transition: { type: "spring", duration: 0.5, bounce: 0.15, delay: 0.4 } }}
              className="space-y-4"
            >
              <Link
                to={P.tours}
                onClick={() => setOpen(false)}
                className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-base font-bold text-black shadow-md shadow-emerald-500/30 transition-[background-color,transform] duration-150 hover:bg-emerald-400 active:scale-[0.98]"
              >
                {ui.bookRide} <FiArrowRight className="h-5 w-5" aria-hidden />
              </Link>
              <div className="flex items-center justify-between text-sm text-gray-500">
                <span>Chachagua · La Fortuna, Costa Rica</span>
                <a
                  href="https://wa.me/50661824352"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-emerald-700"
                >
                  <FaWhatsapp className="h-4 w-4" aria-hidden /> WhatsApp
                </a>
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}

    {/* Spacer for non-overlay pages so content doesn't hide under the fixed navbar */}
    {!isOverlay && <div className="h-[calc(5rem+env(safe-area-inset-top))]" />}
    </>
  );
}
