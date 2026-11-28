import { FiClock, FiUsers, FiCheck, FiChevronDown, FiMap, FiInfo, FiBriefcase } from "react-icons/fi";
import TourImageCarousel from "./TourImageCarousel";
import { useState } from "react";

/**
 * La información del tour, en tres bloques que se leen de un vistazo:
 * 1. «About»: el primer párrafo grande; en el teléfono el resto se abre con
 *    «Read more» (en la computadora se ve todo).
 * 2. «Routes and experience»: el texto y, al lado, lo destacado con checks,
 *    sobre un fondo verde suave.
 * 3. «What to bring»: fichas con ícono. En el teléfono se deslizan de lado
 *    (con el borde de la siguiente asomando); en la computadora, en grilla.
 */
export default function TourOverviewCard({ tour }) {
  const datos = [
    { icon: FiClock, label: "Duration", value: tour.duration },
    tour.capacity ? { icon: FiUsers, label: "Group", value: `Up to ${tour.capacity} guests` } : null,
  ].filter(Boolean);

  return (
    <section className="w-full space-y-4 lg:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 md:text-3xl">{tour.name}</h1>
        <ul className="flex flex-wrap gap-2">
          {datos.map((d) => (
            <li
              key={d.label}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm text-gray-700 ring-1 ring-gray-200"
            >
              <d.icon className="h-4 w-4 text-emerald-600" aria-hidden />
              <span className="sr-only">{d.label}:</span>
              {d.value}
            </li>
          ))}
        </ul>
      </div>

      {/* Image carousel */}
      <TourImageCarousel images={tour.images} />

      <About parrafos={tour.about} />
      <Rutas parrafos={tour.routes} destacados={tour.highlights} />
      <Llevar items={tour.recommendations} />
    </section>
  );
}

/**
 * Bloque desplegable: en el teléfono es un acordeón compacto (solo el título
 * hasta que lo abren); en la computadora siempre se ve abierto.
 */
function Bloque({ icon, title, hint, defaultOpen = false, children, className = "" }) {
  const Icon = icon;
  const [abierto, setAbierto] = useState(defaultOpen);
  return (
    <div className={`rounded-2xl ring-1 ring-emerald-900/10 lg:rounded-3xl ${className}`}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex w-full items-center gap-3 px-4 py-3 text-left lg:pointer-events-none lg:px-7 lg:pt-6 lg:pb-0"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-700/10 text-emerald-800">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold text-gray-900 lg:text-xl">{title}</span>
          {hint && !abierto && <span className="block truncate text-xs text-gray-500 lg:hidden">{hint}</span>}
        </span>
        <FiChevronDown
          className={`h-5 w-5 shrink-0 text-emerald-700 transition-transform duration-300 motion-reduce:transition-none lg:hidden ${abierto ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {/* grid-rows 0fr→1fr: abre y cierra suave sin medir alturas */}
      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none lg:grid-rows-[1fr] ${
          abierto ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-4 pb-4 lg:px-7 lg:pb-7 lg:pt-4">{children}</div>
        </div>
      </div>
    </div>
  );
}

function About({ parrafos = [] }) {
  const [primero, ...resto] = parrafos;
  return (
    <Bloque icon={FiInfo} title="About the tour" hint="Duration, pace and what it's like" className="bg-white">
      <div className="space-y-3 text-[15px] leading-relaxed text-gray-700">
        <p className="text-base text-gray-800 lg:text-[17px]">{primero}</p>
        {resto.map((p, i) => <p key={i}>{p}</p>)}
      </div>
      <Fotos
        items={[
          { src: "/photos/img-4979.webp", alt: "Girl galloping through the river on horseback in La Fortuna", caption: "Splashing through the river" },
          { src: "/booking/horse/image5.webp", alt: "Local guide leading a horse with kids on the trail", caption: "Kids ride with a guide" },
          { src: "/photos/img-9728.webp", alt: "Rider next to his saddled horse in the forest", caption: "Your horse, ready to go" },
        ]}
      />
    </Bloque>
  );
}

function Rutas({ parrafos = [], destacados = [] }) {
  return (
    <Bloque
      icon={FiMap}
      title="Routes and experience"
      hint="Forest trails, farms and river crossings"
      className="bg-white"
    >
      <div className="space-y-3 text-[15px] leading-relaxed text-gray-700">
        {parrafos.map((p, i) => <p key={i}>{p}</p>)}
      </div>
      {destacados.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {destacados.map((d) => (
            <li
              key={d}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700/[0.08] px-3 py-1.5 text-[13px] font-medium text-emerald-900"
            >
              <FiCheck className="h-3.5 w-3.5 text-emerald-700" strokeWidth={3} aria-hidden />
              {d}
            </li>
          ))}
        </ul>
      )}
      <Fotos
        items={[
          { src: "/photos/sloth-dsc9430.webp", alt: "Three-toed sloth in a tree seen during the horseback tour", caption: "Sloths along the way" },
          { src: "/photos/img-4960.webp", alt: "Mother and kids crossing the river on horseback", caption: "River crossings" },
          { src: "/photos/img-9274.webp", alt: "Guest in the river with two water buffalos", caption: "Our water buffalos" },
          { src: "/photos/img-8545.webp", alt: "Guide pointing out wildlife in the trees", caption: "Spotting wildlife" },
        ]}
      />
    </Bloque>
  );
}

function Llevar({ items = [] }) {
  return (
    <Bloque icon={FiBriefcase} title="What to bring" hint={items.map((r) => r.title).join(" · ")} className="bg-white">
      <ul className="grid grid-cols-2 gap-2.5 md:gap-3 xl:grid-cols-3">
        {items.map((r) => {
          const Icon = r.icon;
          return (
            <li key={r.title} className="rounded-2xl bg-white p-3 ring-1 ring-emerald-900/10 md:p-4">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <p className="mt-2.5 text-sm font-semibold text-gray-900">{r.title}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-gray-600">{r.text}</p>
            </li>
          );
        })}
      </ul>
    </Bloque>
  );
}

/**
 * Tira de fotos dentro de un bloque: en el teléfono se desliza de lado (con la
 * siguiente asomando); en la computadora, en grilla.
 */
function Fotos({ items }) {
  return (
    <ul className={`-mx-4 mt-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden ${items.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
      {items.map((f) => (
        <li key={f.src} className="w-[62%] shrink-0 snap-start lg:w-auto">
          <figure className="group/foto relative overflow-hidden rounded-2xl">
            <img
              src={f.src}
              alt={f.alt}
              loading="lazy"
              decoding="async"
              className="aspect-[4/3] w-full object-cover transition duration-700 ease-out group-hover/foto:scale-105"
            />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-2 pt-6 text-xs font-semibold text-white">
              {f.caption}
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
