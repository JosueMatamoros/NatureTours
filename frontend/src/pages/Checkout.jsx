import { useMemo } from "react";
import { useSearchParams, Navigate } from "react-router-dom";
import { TOURS, localizeTour } from "../data/tours";
import { useLang, usePaths } from "../i18n/lang";
import ReserveTourCard from "../components/checkout/ReserveTourCard";
import TourOverviewCard from "../components/checkout/TourOverviewCard";
import Navbar from "../components/home/Navbar";
import WhatsAppButton from "../components/ui/WhatsAppButton";
import { useSEO, SEO_CONFIG } from "../hooks/useSEO";

const ENABLED_TOURS = [1, 2];

export default function Checkout() {
  const [searchParams] = useSearchParams();
  const tourType = Number(searchParams.get("tourType"));
  const lang = useLang();
  const P = usePaths();
  const es = lang === "es";
  useSEO({
    ...SEO_CONFIG.checkout,
    ...(es && {
      title: "Reserva tu tour | Nature Tours La Fortuna",
      description: "Elige la fecha y el tamaño de tu grupo para reservar tu tour en La Fortuna.",
      canonical: "https://naturetourslafortuna.com/es/reservar",
    }),
    lang,
  });

  const isValidTour = ENABLED_TOURS.includes(tourType);

  const tour = useMemo(() => {
    if (!isValidTour) return null;
    return localizeTour(TOURS[tourType], lang);
  }, [isValidTour, tourType, lang]);

  if (!isValidTour) {
    return <Navigate to={P.horseback} replace />;
  }

  return (
    <div>
      <Navbar variant="solid" />

      <div className="mx-auto max-w-6xl px-6 py-5 md:flex md:space-x-6">
        <TourOverviewCard tour={tour} />
        <ReserveTourCard tour={tour} />
      </div>

      <WhatsAppButton message={es ? "Hola, me gustaría más información sobre la cabalgata." : "Hello, I would like more information about the horseback riding tour."} />
    </div>
  );
}
