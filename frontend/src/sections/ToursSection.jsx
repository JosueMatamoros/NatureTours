import React from "react";
import TourCard from "../components/tour/tourCard";
import { useNavigate } from "react-router-dom";
import { useCopy, usePaths, useBookUrl } from "../i18n/lang";

const COPY = {
  en: {
    title: "Horseback riding tours",
    intro: "Experience unique horseback riding adventures surrounded by nature and unforgettable landscapes in La Fortuna, Costa Rica.",
    alt: "Horseback riding tour",
    card: "Horseback Riding Tour",
    desc: "Enjoy an authentic horseback riding experience through natural trails, crossing rivers and exploring the forest while discovering the beauty of the surroundings alongside experienced local guides.",
    stats: { duration: "2 hrs", group: "Up to 12", location: "Forest trails" },
    highlights: ["Local guides", "Bilingual guides", "Calm, trained horses", "Gear included"],
    per: "/ person",
  },
  es: {
    title: "Cabalgatas en La Fortuna",
    intro: "Vive una cabalgata única rodeada de naturaleza y paisajes inolvidables en La Fortuna, Costa Rica.",
    alt: "Tour a caballo en La Fortuna",
    card: "Tour a caballo",
    desc: "Disfruta una cabalgata auténtica por senderos naturales: cruza ríos y recorre el bosque mientras descubres la belleza de la zona junto a guías locales con experiencia.",
    stats: { duration: "2 h", group: "Hasta 12", location: "Bosque" },
    highlights: ["Guías locales", "Guías bilingües", "Caballos mansos", "Equipo incluido"],
    per: "/ persona",
  },
};

export default function ToursSection() {
  const navigate = useNavigate();
  const c = useCopy(COPY);
  const P = usePaths();
  const bookUrl = useBookUrl();

  return (
    <div className="mx-auto max-w-6xl px-4 sm:py-14 py-2 sm:px-6 lg:px-8 space-y-6">
      <div className="text-center">
        <h2 className="mt-6 text-center text-4xl font-extrabold tracking-tight text-[#2B241D] sm:text-5xl lg:text-6xl">
          {c.title}
        </h2>

        <p className="mx-auto mt-4 max-w-3xl text-base leading-relaxed text-emerald-900/70 sm:text-lg">
          {c.intro}
        </p>

        <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-emerald-900/20" />
      </div>

      <TourCard
        imageSrcMobile="/tours/horsebackCoverMobile.webp"
        imageSrcDesktop="/tours/horsebackCoverDesktop.webp"
        imageAlt={c.alt}
        title={c.card}
        description={c.desc}
        stats={c.stats}
        highlights={c.highlights}
        price={60}
        currency="$"
        per={c.per}
        onReserve={() => navigate(bookUrl)}
        onMoreInfo={() => navigate(P.horseback)}
        reverse
      />
    </div>
  );
}
