import { HiOutlineClock, HiOutlineMapPin } from "react-icons/hi2";
import { FiArrowRight } from "react-icons/fi";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/home/Navbar";
import Footer from "../components/home/Footer";
import PartnerToursSection from "../components/tour/PartnerToursSection";
import { usePageSEO } from "../hooks/useSEO";
import { NIGHT_WALK_LIVE, flowPath } from "../seo/seoData";
import { useLang, usePaths } from "../i18n/lang";

const TOURS = [
  {
    id: 2,
    image: "/tours/familyHorsebackRiding.webp",
    price: 60,
    objectPosition: "object-[center_65%]",
    available: true,
    infoKey: "horseback", // página con el detalle completo del tour
    en: {
      title: "Horseback Riding Tour",
      description:
        "Enjoy a memorable horseback riding experience along scenic forest trails and crystal-clear rivers. Ride through lush tropical landscapes, spot local wildlife, and take in the natural beauty that makes Costa Rica truly unforgettable.",
      duration: "2 hours",
      cta: "Select date",
      where: "Forest & rivers",
    },
    es: {
      title: "Tour a caballo",
      description:
        "Vive una cabalgata inolvidable por senderos de bosque y ríos cristalinos. Recorre paisajes tropicales llenos de vida, observa la fauna local y disfruta la belleza natural que hace única a Costa Rica.",
      duration: "2 horas",
      cta: "Elegir fecha",
      where: "Bosque y ríos",
    },
  },
  {
    id: 1,
    image: "/tours/AgalychnisCallidryas.webp",
    price: 55,
    objectPosition: "object-top",
    available: false,
    infoKey: NIGHT_WALK_LIVE ? "nightWalk" : null,
    en: {
      title: "Night Walk Tour",
      description:
        "Join a guided night walk through the tropical forest and discover a completely different side of Costa Rica. Observe nocturnal wildlife such as red-eyed tree frogs, insects, and other fascinating creatures that come to life after sunset.",
      duration: "2 hours",
      cta: "Coming soon",
      badge: "Coming Soon",
      where: "Rainforest",
    },
    es: {
      title: "Caminata nocturna",
      description:
        "Únete a una caminata nocturna guiada por el bosque tropical y descubre una cara completamente distinta de Costa Rica. Observa fauna nocturna como la rana de ojos rojos, insectos y otras criaturas fascinantes que cobran vida al caer el sol.",
      duration: "2 horas",
      cta: "Muy pronto",
      badge: "Muy pronto",
      where: "Bosque lluvioso",
    },
  },
];

const UI = {
  en: {
    h1: "Tours in La Fortuna",
    intro: "Guided experiences by a local family near Arenal Volcano: horseback riding with river crossings through forest and farms, and a night walk to discover the rainforest after dark.",
    details: "See tour details", duration: "Duration", where: "Where", from: "From", per: "/ person",
    bookAria: (t) => `Book the ${t}`,
  },
  es: {
    h1: "Tours en La Fortuna",
    intro: "Experiencias guiadas por una familia local cerca del Volcán Arenal: cabalgata con cruce de río por bosque y fincas, y una caminata nocturna para descubrir el bosque de noche.",
    details: "Ver detalles del tour", duration: "Duración", where: "Dónde", from: "Desde", per: "/ persona",
    bookAria: (t) => `Reservar: ${t}`,
  },
};

export default function SelecTour() {
  const navigate = useNavigate();
  const lang = useLang();
  const ui = UI[lang];
  const P = usePaths();
  usePageSEO("tours");

  return (
    <div>
      <Navbar variant="solid" />

      <main className="mx-auto max-w-6xl px-4 ">
        {/* HEADER */}
        <header className=" mb-6 md:mb-16  text-center">
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-[#2B241D] sm:text-5xl lg:text-6xl">
            {ui.h1}
          </h1>

          <p className="mx-auto mt-4 max-w-3xl text-base leading-relaxed text-emerald-900/70 sm:text-lg">
            {ui.intro}
          </p>

          <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-emerald-900/20" />
        </header>

        {/* GRID */}
        <section className="grid gap-10 md:grid-cols-2  mb-6  md:mb-16">
          {TOURS.map((base) => {
            const tour = { ...base, ...base[lang], infoHref: base.infoKey ? P[base.infoKey] : null };
            const isDisabled = !tour.available;

            return (
              <article
                key={tour.id}
                className="group relative flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_10px_30px_rgba(6,78,59,0.10)] ring-1 ring-black/5 transition duration-500 hover:-translate-y-1 hover:shadow-[0_22px_50px_rgba(6,78,59,0.16)]"
              >
                {/* IMAGE: limpia, nada encima que tape a la gente */}
                <div className="relative h-[260px] overflow-hidden sm:h-[300px]">
                  <img
                    src={tour.image}
                    alt={tour.title}
                    className={`h-full w-full object-cover ${tour.objectPosition} transition duration-700 ease-out group-hover:scale-105 ${
                      isDisabled ? "grayscale" : ""
                    }`}
                    loading="lazy"
                  />
                  {tour.badge && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="rounded-full bg-amber-400 px-6 py-2 text-sm font-bold uppercase tracking-wider text-amber-950 shadow-lg">
                        {tour.badge}
                      </span>
                    </div>
                  )}
                </div>

                {/* CONTENT */}
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-600/80">
                    La Fortuna · Arenal
                  </p>
                  <h3 className="mt-1 text-2xl font-bold tracking-tight text-emerald-900">{tour.title}</h3>

                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{tour.description}</p>

                  {/* Único enlace que va al detalle; z-20 sobre el overlay */}
                  {tour.infoHref && (
                    <Link
                      to={tour.infoHref}
                      className="group/more relative z-20 mt-1 inline-flex w-fit items-center gap-1 text-sm font-semibold text-emerald-700"
                    >
                      {ui.details}
                      <FiArrowRight className="h-4 w-4 transition-transform group-hover/more:translate-x-1" />
                    </Link>
                  )}

                  {/* Datos */}
                  <div className="mb-5 mt-4 grid grid-cols-2 rounded-2xl bg-gradient-to-br from-emerald-50 via-[#F5F5F0] to-[#F5F5F0] p-1.5 ring-1 ring-emerald-100/70">
                    <Fact icon={HiOutlineClock} label={ui.duration} value={tour.duration} />
                    <Fact icon={HiOutlineMapPin} label={ui.where} value={tour.where} />
                  </div>

                  {/* Precio + botón */}
                  <div className="mt-auto flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                    <div>
                      <div className="text-[11px] uppercase tracking-wide text-slate-400">{ui.from}</div>
                      <div className="flex items-baseline gap-1">
                        <span className={`text-2xl font-bold ${isDisabled ? "text-slate-400" : "text-emerald-600"}`}>${tour.price}</span>
                        <span className="text-xs text-slate-500">{ui.per}</span>
                      </div>
                    </div>

                    <button
                      disabled={isDisabled}
                      onClick={() => {
                        if (isDisabled) return;
                        navigate(`${flowPath("checkout", lang)}?tourType=${tour.id}`);
                      }}
                      className={[
                        "group/btn relative z-20 inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition",
                        isDisabled
                          ? "cursor-not-allowed bg-slate-100 text-slate-400"
                          : "bg-emerald-700 text-white shadow-md shadow-emerald-700/20 hover:bg-emerald-800 active:scale-95",
                      ].join(" ")}
                    >
                      {tour.cta}
                      {!isDisabled && <FiArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />}
                    </button>
                  </div>
                </div>

                {/* Enlace que cubre la tarjeta: tocarla lleva al booking del
                    tour (z-10, bajo el botón y "See tour details"). */}
                {!isDisabled && (
                  <Link
                    to={`${flowPath("checkout", lang)}?tourType=${tour.id}`}
                    className="absolute inset-0 z-10"
                    aria-label={ui.bookAria(tour.title)}
                  />
                )}
              </article>
            );
          })}
        </section>
      </main>

      <PartnerToursSection />

      <Footer />
    </div>
  );
}

function Fact({ icon, label, value }) {
  const Icon = icon;
  return (
    <div className="flex items-center gap-2.5 px-2 py-2">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-100">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
        <span className="block truncate text-[13px] font-bold text-slate-800">{value}</span>
      </span>
    </div>
  );
}
