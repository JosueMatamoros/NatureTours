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

  const prev = () =>
    setCurrent((c) => (c === 0 ? visibleImages.length - 1 : c - 1));

  const next = () =>
    setCurrent((c) => (c === visibleImages.length - 1 ? 0 : c + 1));

  if (!visibleImages.length) return null;

  return (
    <section className="space-y-4">
      <div className="group relative overflow-hidden rounded-2xl">
        <div
          className="flex transition-transform duration-500 ease-out"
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

        <ArrowButton side="left" onClick={prev} icon={FiChevronLeft} />
        <ArrowButton side="right" onClick={next} icon={FiChevronRight} />

        {/* Contador (con muchas fotos los puntitos no caben) */}
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold tabular-nums text-white backdrop-blur-sm">
          {current + 1} / {visibleImages.length}
        </div>
      </div>

      <div className="flex gap-3 overflow-x-auto scroll-smooth p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {visibleImages.map((img, i) => (
          <button
            key={i}
            ref={(el) => (thumbRefs.current[i] = el)}
            onClick={() => setCurrent(i)}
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

function ArrowButton({ side, onClick, icon: Icon }) {
  const position = side === "left" ? "left-4" : "right-4";

  return (
    <button
      onClick={onClick}
      aria-label={`${side} arrow`}
      className={[
        "absolute top-1/2 z-10 -translate-y-1/2",
        position,
        "group/arrow flex h-11 w-11 items-center justify-center rounded-full",
        "bg-white/70 backdrop-blur-md shadow-md",
        "transition-all duration-300",
        "hover:scale-110 hover:bg-white",
        "active:scale-95",
      ].join(" ")}
    >
      <Icon className="h-5 w-5 text-gray-900 transition-transform duration-300 group-hover/arrow:scale-110" />
    </button>
  );
}
