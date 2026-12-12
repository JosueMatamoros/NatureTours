// components/tour/TourCard.jsx
// Tarjeta del tour (home). La foto va limpia (nada encima que tape gente o
// caballos); los datos van en una franja ordenada de 3 columnas.
import {
  HiCheckCircle,
  HiOutlineClock,
  HiOutlineUsers,
  HiOutlineMapPin,
  HiArrowRight,
} from "react-icons/hi2";
import { useCopy } from "../../i18n/lang";

const COPY = {
  en: { duration: "Duration", group: "Group", where: "Where", more: "More details", from: "From", book: "Book Now" },
  es: { duration: "Duración", group: "Grupo", where: "Dónde", more: "Más detalles", from: "Desde", book: "Reservar" },
};

export default function TourCard({
  imageSrcMobile,
  imageSrcDesktop,
  imageAlt,
  title,
  description,
  stats,
  highlights,
  price,
  oldPrice,
  currency,
  per,
  onReserve,
  onMoreInfo,
  reverse = false,
}) {
  const c = useCopy(COPY);
  const facts = [
    { icon: HiOutlineClock, label: c.duration, value: stats.duration },
    { icon: HiOutlineUsers, label: c.group, value: stats.group },
    { icon: HiOutlineMapPin, label: c.where, value: stats.location },
  ];

  return (
    <article className="group w-full overflow-hidden rounded-3xl bg-white shadow-[0_10px_30px_rgba(6,78,59,0.10)] ring-1 ring-black/5 transition duration-500 hover:-translate-y-1 hover:shadow-[0_22px_50px_rgba(6,78,59,0.16)]">
      <div
        className={`grid items-stretch grid-cols-1 ${
          reverse ? "lg:grid-cols-[1fr_440px]" : "lg:grid-cols-[440px_1fr]"
        }`}
      >
        {/* IMAGE (sin nada encima) */}
        <div className={`relative overflow-hidden ${reverse ? "lg:order-2" : "lg:order-1"} aspect-[4/3] sm:aspect-auto sm:h-72 lg:h-full`}>
          <picture>
            <source media="(min-width: 1024px)" srcSet={imageSrcDesktop} />
            <img
              src={imageSrcMobile}
              alt={imageAlt}
              className="h-full w-full object-cover object-[50%_40%] transition duration-700 ease-out group-hover:scale-105"
              loading="lazy"
            />
          </picture>
        </div>

        {/* CONTENT */}
        <div className={`relative flex h-full flex-col gap-4 p-5 lg:gap-4 lg:p-7 ${reverse ? "lg:order-1" : "lg:order-2"}`}>
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-600/80">La Fortuna · Arenal</p>
            <h3 className="text-2xl font-bold tracking-tight text-emerald-800 lg:text-3xl">{title}</h3>
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600 lg:line-clamp-none">{description}</p>
            <button
              type="button"
              onClick={onMoreInfo}
              className="group/more mt-1 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700"
            >
              {c.more}
              <HiArrowRight className="h-4 w-4 transition-transform group-hover/more:translate-x-1" />
            </button>
          </div>

          {/* Franja de datos: 3 columnas iguales */}
          <div className="grid grid-cols-3 rounded-2xl bg-gradient-to-br from-emerald-50 via-[#F5F5F0] to-[#F5F5F0] p-1.5 ring-1 ring-emerald-100/70">
            {facts.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.label}
                  className="flex flex-col items-center px-1 py-2 text-center"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-100 transition duration-300 group-hover:-translate-y-0.5">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{f.label}</span>
                  <span className="whitespace-nowrap text-[13px] font-bold text-slate-800">{f.value}</span>
                </div>
              );
            })}
          </div>

          <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
            {highlights.map((item, i) => (
              <li key={i} className="flex items-center gap-1.5 text-[13px] text-slate-600">
                <HiCheckCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate">{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-auto flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-slate-400">{c.from}</div>
              <div className="flex items-baseline gap-1.5">
                {oldPrice && (
                  <span className="text-base text-slate-400 line-through">
                    {currency}
                    {oldPrice}
                  </span>
                )}
                <span className="text-2xl font-bold text-emerald-600 lg:text-3xl">
                  {currency}
                  {price}
                </span>
                <span className="text-xs text-slate-500">{per}</span>
              </div>
            </div>

            <button
              onClick={onReserve}
              className="group/btn inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-700/20 transition hover:bg-emerald-800 active:scale-95"
            >
              {c.book}
              <HiArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
