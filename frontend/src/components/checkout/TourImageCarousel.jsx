import { useEffect, useMemo, useRef, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";

export default function TourImageCarousel({ images = [] }) {
  const [current, setCurrent] = useState(0);
  const thumbRefs = useRef([]);

  // On phones: hide desktopOnly images and apply the mobile-specific order
  const isMobile = useIsMobile();
  const visibleImages = useMemo(() => {
    const normalized = images.map((img) =>
      typeof img === "string" ? { src: img } : img
    );

    if (!isMobile) return normalized.map((img) => img.src);

    return normalized
      .filter((img) => !img.desktopOnly)
      .sort((a, b) => (a.mobileOrder ?? 0) - (b.mobileOrder ?? 0))
      .map((img) => img.src);
  }, [images, isMobile]);

  useEffect(() => {
    setCurrent(0);
  }, [visibleImages.length]);

  // Keep the active thumbnail in view as the carousel advances
  useEffect(() => {
    const el = thumbRefs.current[current];
    if (el) {
      el.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [current]);

  // Al dar la vuelta (última → primera y al revés) se salta sin animación,
  // para que no se vea pasar todo el carrusel de regreso.
  const [animar, setAnimar] = useState(true);
  const ir = (i) => {
    const n = visibleImages.length;
    const destino = (i + n) % n;
    setAnimar(Math.abs(destino - current) === 1);
    setCurrent(destino);
  };
  const prev = () => ir(current - 1);
  const next = () => ir(current + 1);

  // Deslizar con el dedo en el teléfono
  const toqueX = useRef(null);
  const onTouchStart = (e) => (toqueX.current = e.touches[0].clientX);
  const onTouchEnd = (e) => {
    if (toqueX.current == null) return;
    const dx = e.changedTouches[0].clientX - toqueX.current;
    toqueX.current = null;
    if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
  };

  if (!visibleImages.length) return null;

  return (
    <section className="space-y-4">
      <div className="group relative overflow-hidden rounded-2xl" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div
          className={`flex ${animar ? "transition-transform duration-500 ease-out motion-reduce:transition-none" : ""}`}
          style={{ transform: `translateX(-${current * 100}%)` }}
        >
          {visibleImages.map((img, i) => (
            <img
              key={i}
              src={img}
              alt={`Horseback riding tour La Fortuna photo ${i + 1}`}
              loading={i < 2 ? "eager" : "lazy"}
              decoding="async"
              className="h-125 w-full shrink-0 object-cover"
            />
          ))}
        </div>

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-black/0 to-black/0" />

        {/* Controles: una sola pastilla abajo al centro (flechas + contador),
            así no tapan la foto. */}
        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/45 p-1 text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
          <NavButton onClick={prev} label="Previous photo" icon={FiChevronLeft} />
          <span className="min-w-[3.25rem] px-1 text-center text-xs font-semibold tabular-nums">
            {current + 1} / {visibleImages.length}
          </span>
          <NavButton onClick={next} label="Next photo" icon={FiChevronRight} />
        </div>
      </div>

      <div className="flex gap-3 overflow-x-auto scroll-smooth p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {visibleImages.map((img, i) => (
          <button
            key={i}
            ref={(el) => (thumbRefs.current[i] = el)}
            onClick={() => ir(i)}
            className={[
              "relative shrink-0 overflow-hidden rounded-lg transition-all duration-300",
              i === current ? "ring-2 ring-emerald-600" : "opacity-80 hover:opacity-100",
            ].join(" ")}
          >
            <img
              src={img}
              alt={`Thumbnail ${i + 1}`}
              loading="lazy"
              decoding="async"
              className="h-20 w-28 object-cover transition-transform duration-300 hover:scale-105"
            />
            {i === current && <span className="absolute inset-0 bg-emerald-600/10" />}
          </button>
        ))}
      </div>
    </section>
  );
}

function useIsMobile(breakpoint = 768) {
  const query = `(max-width: ${breakpoint - 1}px)`;
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = (e) => setIsMobile(e.matches);
    mql.addEventListener("change", onChange);
    setIsMobile(mql.matches);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return isMobile;
}

function NavButton({ onClick, label, icon }) {
  const Icon = icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-white/20 active:scale-90"
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}
