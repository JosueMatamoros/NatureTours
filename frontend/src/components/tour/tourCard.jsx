// components/tour/TourCard.jsx
// Tarjeta del tour (home). Compacta en el celular: precio y duración sobre la
// foto, datos en chips y la descripción recortada.
import {
  HiCheckCircle,
  HiOutlineClock,
  HiOutlineUsers,
  HiOutlineMapPin,
  HiArrowRight,
} from "react-icons/hi2";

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
  return (
    <article className="group w-full overflow-hidden rounded-3xl bg-white shadow-[0_10px_30px_rgba(6,78,59,0.10)] ring-1 ring-black/5 transition duration-500 hover:-translate-y-1 hover:shadow-[0_22px_50px_rgba(6,78,59,0.16)]">
      <div
        className={`grid items-stretch grid-cols-1 ${
          reverse ? "lg:grid-cols-[1fr_440px]" : "lg:grid-cols-[440px_1fr]"
        } lg:min-h-[400px]`}
      >
        {/* IMAGE */}
        <div
          className={`relative overflow-hidden ${reverse ? "lg:order-2" : "lg:order-1"} h-52 sm:h-64 lg:h-full`}
        >
          <picture>
            <source media="(min-width: 1024px)" srcSet={imageSrcDesktop} />
            <img
              src={imageSrcMobile}
              alt={imageAlt}
              className="h-full w-full object-cover object-[50%_30%] transition duration-700 ease-out group-hover:scale-105"
              loading="lazy"
            />
          </picture>

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/0 to-transparent" />

          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-sm backdrop-blur">
            <HiOutlineClock className="h-4 w-4" />
            {stats.duration}
          </span>

          <div className="absolute bottom-3 left-3 rounded-2xl bg-white/95 px-3 py-1.5 shadow-sm backdrop-blur lg:hidden">
            <span className="text-[10px] uppercase tracking-wide text-slate-500">From </span>
            <span className="text-lg font-bold text-emerald-700">
              {currency}
              {price}
            </span>
            <span className="text-xs text-slate-500"> {per}</span>
          </div>
        </div>

        {/* CONTENT */}
        <div
          className={`flex h-full flex-col gap-4 p-5 lg:gap-6 lg:p-8 ${reverse ? "lg:order-1" : "lg:order-2"}`}
        >
          <div>
            <h3 className="text-2xl font-bold tracking-tight text-emerald-700 lg:text-3xl">{title}</h3>
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600 lg:line-clamp-none">{description}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Chip icon={HiOutlineUsers} value={stats.group} />
            <Chip icon={HiOutlineMapPin} value={stats.location} />
          </div>

          <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
            {highlights.map((item, i) => (
              <li key={i} className="flex items-start gap-1.5 text-[13px] leading-5 text-slate-600">
                <HiCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="hidden lg:block">
              <div className="text-xs text-slate-500">From</div>
              <div className="flex items-baseline gap-2">
                {oldPrice && (
                  <span className="text-lg text-slate-400 line-through">
                    {currency}
                    {oldPrice}
                  </span>
                )}
                <span className="text-3xl font-bold text-emerald-600">
                  {currency}
                  {price}
                </span>
                <span className="text-sm text-slate-500">{per}</span>
              </div>
            </div>

            <div className="flex w-full gap-2 lg:w-auto">
              <button
                onClick={onMoreInfo}
                className="flex-1 rounded-xl border border-emerald-700/30 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:border-emerald-700 hover:bg-emerald-50 active:scale-95 lg:flex-none"
              >
                Details
              </button>
              <button
                onClick={onReserve}
                className="group/btn inline-flex flex-[2] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-700/20 transition hover:bg-emerald-800 active:scale-95 lg:flex-none"
              >
                Book Now
                <HiArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function Chip({ icon: Icon, value }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F0] px-3 py-1.5 text-xs font-semibold text-slate-700">
      <Icon className="h-4 w-4 text-emerald-700" />
      {value}
    </span>
  );
}
