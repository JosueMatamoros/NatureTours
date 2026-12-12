import { useEffect, useMemo, useState } from "react";
import { PiHandTap } from "react-icons/pi";
import { useCopy } from "../../i18n/lang";

const COPY = {
  en: {
    title: "River crossings on horseback",
    intro: "One of the highlights of our horseback riding tour is crossing beautiful rivers in La Fortuna. These spots are perfect for family photos, short breaks, and letting children explore nature in a calm and safe environment.",
    change: "Show next photo", tap: "Tap to explore",
    photo: (n) => `Horseback riding adventure La Fortuna photo ${n}`,
    alts: [
      "Happy group raising their arms on a horseback tour in La Fortuna",
      "Girl resting on a water buffalo in the river in La Fortuna",
      "Couple on horseback crossing a tropical river in Costa Rica",
      "Nature Tours guide leading riders on a country road in La Fortuna",
      "Kids on horseback crossing a river in La Fortuna",
      "Visitors taking a selfie with a water buffalo in the river",
    ],
  },
  es: {
    title: "Cruce de ríos a caballo",
    intro: "Uno de los mejores momentos de nuestra cabalgata es cruzar los ríos de La Fortuna. Son lugares perfectos para fotos en familia, pausas cortas y para que los niños exploren la naturaleza en un ambiente tranquilo y seguro.",
    change: "Ver la siguiente foto", tap: "Toca para ver más",
    photo: (n) => `Cabalgata en La Fortuna, foto ${n}`,
    alts: [
      "Grupo feliz levantando los brazos en una cabalgata en La Fortuna",
      "Niña descansando sobre un búfalo de agua en el río en La Fortuna",
      "Pareja a caballo cruzando un río tropical en Costa Rica",
      "Guía de Nature Tours guiando jinetes por un camino rural en La Fortuna",
      "Niños a caballo cruzando un río en La Fortuna",
      "Visitantes tomándose una selfie con un búfalo de agua en el río",
    ],
  },
};

const TourImagesBento = ({ images, mobileImages }) => {
  const c = useCopy(COPY);
  // En el teléfono la foto va vertical (4:5): mejor fotos verticales para que
  // no salga gente cortada.
  const mobile = mobileImages?.length ? mobileImages : images;
  const total = mobile?.length ?? 0;

  const imgClass = "h-full w-full object-cover rounded-2xl";

  // MOBILE state
  const [active, setActive] = useState(0);
  const [phase, setPhase] = useState("in"); // "in" | "out"
  const [pending, setPending] = useState(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const mobilePoses = useMemo(
    () => [
      { r: -3, x: -4, y: 2 },
      { r: 2, x: 3, y: 1 },
      { r: -1, x: 2, y: -1 },
      { r: 3, x: -2, y: 2 },
      { r: -2, x: 4, y: 0 },
      { r: 1, x: -3, y: -1 },
    ],
    []
  );

  // Mazo de fotos: la de arriba sale volando y deja ver la siguiente, que ya
  // estaba cargada debajo. Así nunca reaparece la misma foto antes de cambiar.
  const onNext = () => {
    if (phase === "out") return; // evita toques repetidos durante la salida
    setHasInteracted(true);
    setPending((active + 1) % total);
    setPhase("out");
  };

  useEffect(() => {
    if (phase !== "out") return;
    const t = setTimeout(() => {
      setActive(pending ?? 0);
      setPhase("in");
      setPending(null);
    }, 300); // duración de la salida
    return () => clearTimeout(t);
  }, [phase, pending]);

  // Precarga todas las fotos del teléfono para que el cambio sea instantáneo.
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia("(max-width: 767px)").matches) return;
    (mobile || []).forEach((src) => {
      const im = new Image();
      im.src = src;
    });
  }, [mobile]);

  if (!images || images.length < 6) return null;

  const pose = mobilePoses[active % mobilePoses.length];
  const nextIdx = (active + 1) % total;
  const nextPose = mobilePoses[nextIdx % mobilePoses.length];

  return (
    <section className="mx-auto max-w-6xl px-4 py-6 sm:py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="text-center">
        <h2 className="mt-0 text-center text-4xl font-extrabold tracking-tight text-[#2B241D] sm:text-5xl lg:text-6xl">
          {c.title}
        </h2>

        <p className="mx-auto mt-4 max-w-3xl text-base leading-relaxed text-emerald-900/70 sm:text-lg">
          {c.intro}
        </p>

        <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-emerald-900/20" />
      </div>

      <div className="mx-auto max-w-7xl overflow-hidden rounded-3xl p-1">
        {/* MOBILE:*/}
        <div className="md:hidden  p-6">
          <button
            type="button"
            onClick={onNext}
            className="relative w-full"
            aria-label={c.change}
          >
            <div className="relative aspect-[4/5] w-full">
              {/* Debajo: la siguiente foto, ya cargada */}
              <img
                key={`b-${nextIdx}`}
                src={mobile[nextIdx]}
                alt=""
                aria-hidden
                className={`${imgClass} absolute inset-0 shadow-lg ring-1 ring-black/10`}
                style={{ transform: `translate(${nextPose.x}px, ${nextPose.y}px) rotate(${nextPose.r}deg)` }}
                draggable={false}
              />
              {/* Arriba: la foto actual; al tocar sale volando a la derecha */}
              <img
                key={`t-${active}`}
                src={mobile[active]}
                alt={c.photo(active + 1)}
                className={`${imgClass} absolute inset-0 shadow-xl ring-1 ring-black/10 transition-[transform,opacity] duration-300 ease-in motion-reduce:transition-none`}
                style={{
                  transform:
                    phase === "in"
                      ? `translate(${pose.x}px, ${pose.y}px) rotate(${pose.r}deg)`
                      : `translate(${pose.x + 140}px, ${pose.y - 10}px) rotate(${pose.r + 14}deg)`,
                  opacity: phase === "in" ? 1 : 0,
                }}
                draggable={false}
              />

              {/* Touch indicator - disappears after first tap */}
              {!hasInteracted && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="flex flex-col items-center gap-2">
                    <div className="relative">
                      <PiHandTap className="h-14 w-14 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] animate-[tap_1.2s_ease-in-out_infinite]" />
                      {/* Ripple effect */}
                      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white/80 animate-[ripple_1.2s_ease-out_infinite]" />
                    </div>
                    <span className="rounded-full bg-black/50 backdrop-blur-sm px-4 py-1.5 text-sm text-white font-medium shadow-lg">
                      {c.tap}
                    </span>
                  </div>
                </div>
              )}

              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
                {active + 1} / {total}
              </div>
            </div>
          </button>
        </div>

        {/* DESKTOP:*/}
        <div className="hidden md:block">

          <style>{`
            @keyframes tap {
              0%, 100% { transform: translateY(0) scale(1); }
              50% { transform: translateY(8px) scale(0.95); }
            }
            @keyframes ripple {
              0% { transform: translate(-50%, 0) scale(0); opacity: 1; }
              50% { transform: translate(-50%, 0) scale(2); opacity: 0.5; }
              100% { transform: translate(-50%, 0) scale(3); opacity: 0; }
            }
          `}</style>
          <div className="grid grid-cols-12 gap-1">
            {/* Hero grande */}
            <div className="col-span-12 md:col-span-8 row-span-2">
              <img src={images[0]} alt={c.alts[0]} className={imgClass} />
            </div>

            {/* Top right */}
            <div className="col-span-12 md:col-span-4">
              <img src={images[1]} alt={c.alts[1]} className={imgClass} />
            </div>

            {/* Bottom right */}
            <div className="col-span-12 md:col-span-4">
              <img src={images[2]} alt={c.alts[2]} className={imgClass} />
            </div>

            {/* Bottom left small */}
            <div className="col-span-12 md:col-span-4">
              <img src={images[3]} alt={c.alts[3]} className={imgClass} />
            </div>

            {/* Bottom center wide */}
            <div className="col-span-12 md:col-span-4">
              <img src={images[4]} alt={c.alts[4]} className={imgClass} />
            </div>

            {/* Bottom right tall */}
            <div className="col-span-12 md:col-span-4">
              <img src={images[5]} alt={c.alts[5]} className={imgClass} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default TourImagesBento;
