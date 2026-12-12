import { useEffect, useMemo, useRef, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { useLang } from "../../i18n/lang";

export default function TourImageCarousel({ images = [] }) {
  const es = useLang() === "es";
  // Carrusel infinito: la pista lleva una copia de la última foto al inicio y
  // de la primera al final. «pos» es la posición en la pista (1 = primera foto);
  // al llegar a una copia se salta sin animación a la foto real.
  const [pos, setPos] = useState(1);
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

  const n = visibleImages.length;
  const current = n ? (((pos - 1) % n) + n) % n : 0;

  useEffect(() => {
    setPos(1);
  }, [n]);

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

  const [animar, setAnimar] = useState(true);
  // i = índice de foto (-1 y n son las copias de los extremos)
  const ir = (i) => {
    if (pos <= 0 || pos >= n + 1) return; // esperando el salto desde una copia
    setAnimar(true);
    setPos(Math.max(-1, Math.min(n, i)) + 1);
  };
  const prev = () => ir(current - 1);
  const next = () => ir(current + 1);
  const onTransitionEnd = () => {
    if (pos === 0 || pos === n + 1) {
      setAnimar(false);
      setPos(pos === 0 ? n : 1);
    }
  };
  const pista = n ? [visibleImages[n - 1], ...visibleImages, visibleImages[0]] : [];

  // Deslizar con el dedo en el teléfono: la foto sigue al dedo y al soltar
  // pasa a la siguiente (o vuelve a su lugar si el gesto fue corto).
  const toque = useRef(null);
  const [arrastre, setArrastre] = useState(0);
  const onTouchStart = (e) => {
    const t = e.touches[0];
    toque.current = { x: t.clientX, y: t.clientY, horizontal: null };
  };
  const onTouchMove = (e) => {
    const ini = toque.current;
    if (!ini) return;
    const t = e.touches[0];
    const dx = t.clientX - ini.x;
    const dy = t.clientY - ini.y;
    if (ini.horizontal === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      ini.horizontal = Math.abs(dx) > Math.abs(dy);
    }
    if (ini.horizontal) setArrastre(dx);
  };
  const onTouchEnd = () => {
    const ini = toque.current;
    toque.current = null;
    const dx = arrastre;
    setArrastre(0);
    if (!ini?.horizontal) return;
    if (dx < -50) next();
    else if (dx > 50) prev();
    else setAnimar(true);
  };

  // En la computadora: arrastrar con el mouse (igual que con el dedo)…
  const onPointerDown = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("button")) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    toque.current = { x: e.clientX, y: e.clientY, horizontal: null };
  };
  const onPointerMove = (e) => {
    if (e.pointerType !== "mouse" || !toque.current) return;
    onTouchMove({ touches: [{ clientX: e.clientX, clientY: e.clientY }] });
  };
  const onPointerUp = (e) => {
    if (e.pointerType !== "mouse" || !toque.current) return;
    const dx = e.clientX - toque.current.x;
    const dy = e.clientY - toque.current.y;
    toque.current = null;
    setArrastre(0);
    if (Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < -50) next();
    else if (dx > 50) prev();
  };

  // …y deslizar con dos dedos en el trackpad.
  const ruedaBloqueada = useRef(false);
  const onWheel = (e) => {
    if (Math.abs(e.deltaX) < 25 || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
    if (ruedaBloqueada.current) return;
    ruedaBloqueada.current = true;
    setTimeout(() => (ruedaBloqueada.current = false), 550);
    if (e.deltaX > 0) next();
    else prev();
  };

  if (!visibleImages.length) return null;

  return (
    <section className="space-y-4">
      <div
        className="group relative cursor-grab touch-pan-y select-none overflow-hidden rounded-2xl active:cursor-grabbing"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        style={{ overscrollBehaviorX: "contain" }}
      >
        <div
          className={`flex ${animar && arrastre === 0 ? "transition-transform duration-500 ease-out motion-reduce:transition-none" : ""}`}
          style={{ transform: `translateX(calc(-${pos * 100}% + ${arrastre}px))` }}
          onTransitionEnd={onTransitionEnd}
        >
          {pista.map((img, i) => (
            <img
              key={i}
              src={img}
              alt={i === 0 || i === n + 1 ? "" : (es ? `Cabalgata en La Fortuna, foto ${i}` : `Horseback riding tour La Fortuna photo ${i}`)}
              aria-hidden={i === 0 || i === n + 1 ? true : undefined}
              loading={i <= 2 ? "eager" : "lazy"}
              draggable={false}
              decoding="async"
              className="h-125 w-full shrink-0 object-cover"
            />
          ))}
        </div>

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-black/0 to-black/0" />

        {/* Controles: una sola pastilla abajo al centro (flechas + contador),
            así no tapan la foto. */}
        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-black/45 p-1 text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md">
          <NavButton onClick={prev} label={es ? "Foto anterior" : "Previous photo"} icon={FiChevronLeft} />
          <span className="min-w-[3.25rem] px-1 text-center text-xs font-semibold tabular-nums">
            {current + 1} / {visibleImages.length}
          </span>
          <NavButton onClick={next} label={es ? "Foto siguiente" : "Next photo"} icon={FiChevronRight} />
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
              alt={es ? `Miniatura ${i + 1}` : `Thumbnail ${i + 1}`}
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
      className="grid h-9 w-9 place-items-center rounded-full outline-none transition hover:bg-white/20 focus-visible:bg-white/25 active:scale-90"
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}
