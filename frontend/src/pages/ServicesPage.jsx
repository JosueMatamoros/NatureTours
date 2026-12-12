import React from "react";
import { useNavigate } from "react-router-dom";
import {
  HiOutlineShieldCheck,
  HiOutlineTruck,
  HiOutlineLocationMarker,
  HiOutlinePhone,
  HiOutlineHome,
} from "react-icons/hi";
import { FiCoffee, FiStar } from "react-icons/fi";
import StaysCarouselGrid from "../components/services/StaysCarouselGrid";
import Navbar from "../components/home/Navbar";
import Footer from "../components/home/Footer";
import { usePageSEO } from "../hooks/useSEO";
import { useCopy, usePaths } from "../i18n/lang";

const COPY = {
  en: {
    askTransport: "Hello, I would like to ask about transportation services (airport transfers, hotel pickups, etc.)",
    askFood: "Hello, I would like to ask about restaurant recommendations and local food options.",
    badge: "Services from our partners", h1: "Additional Services",
    intro: ["While we don't offer these services directly, we work with", "trusted partners and family-owned businesses", "who can help complete your travel experience."],
    transport: "Transportation",
    transportText: "We can connect you with private transportation options to take you from the airport or your home to your destination. Comfortable vehicles and trusted drivers.",
    airport: "Airport transfers", pickups: "Hotel & airbnb pickups",
    ask: "Ask us and we'll connect you",
    food: "Restaurants & Food",
    foodText: "We partner with local restaurants and family-owned businesses that offer delicious traditional food. We can help coordinate your lunches or dinners during your stay.",
    local: "Local traditional food", family: "Family-owned businesses",
    stays: "Featured Stays",
  },
  es: {
    askTransport: "Hola, quisiera consultar por servicios de transporte (traslados al aeropuerto, recogida en el hotel, etc.)",
    askFood: "Hola, quisiera recomendaciones de restaurantes y opciones de comida local.",
    badge: "Servicios de nuestros socios", h1: "Servicios adicionales",
    intro: ["Aunque no ofrecemos estos servicios directamente, trabajamos con", "socios de confianza y negocios familiares", "que pueden ayudarte a completar tu viaje."],
    transport: "Transporte",
    transportText: "Te ponemos en contacto con opciones de transporte privado para llevarte desde el aeropuerto o tu casa hasta tu destino. Vehículos cómodos y choferes de confianza.",
    airport: "Traslados al aeropuerto", pickups: "Recogida en hotel y Airbnb",
    ask: "Pregúntanos y te conectamos",
    food: "Restaurantes y comida",
    foodText: "Trabajamos con restaurantes locales y negocios familiares que ofrecen comida típica deliciosa. Podemos ayudarte a coordinar tus almuerzos o cenas durante tu estadía.",
    local: "Comida típica local", family: "Negocios familiares",
    stays: "Hospedajes destacados",
  },
};

export default function ServicesPage() {
  const navigate = useNavigate();
  const c = useCopy(COPY);
  const P = usePaths();
  usePageSEO("services");

  const handleAskTransportation = () => {
    navigate(P.contact, { state: { message: c.askTransport } });
  };

  const handleAskFood = () => {
    navigate(P.contact, { state: { message: c.askFood } });
  };

  return (
    <div>
      <Navbar variant="solid" />
      <section className="relative overflow-hidden py-6 sm:py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          {/* Top badge */}
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-900/15 bg-white/70 px-4 py-2 text-sm font-medium text-emerald-900 shadow-sm">
              <HiOutlineShieldCheck className="h-4 w-4" />
              {c.badge}
            </span>
          </div>

          {/* Title */}
          <div className="text-center">
            <h1 className="mt-4 text-center text-4xl font-extrabold tracking-tight text-[#2B241D] sm:text-5xl lg:text-6xl">
              {c.h1}
            </h1>

            <p className="mx-auto mt-4 max-w-3xl text-base leading-relaxed text-emerald-900/70 sm:text-lg">
              {c.intro[0]}{" "}
              <span className="font-semibold text-[#2B241D]">
                {c.intro[1]}
              </span>{" "}
              {c.intro[2]}
            </p>

            <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-emerald-900/20" />
          </div>

          {/* Cards */}
          <div className="mt-10 grid gap-6 lg:mt-14 lg:grid-cols-2">
            {/* Card 1 */}
            <article className="relative overflow-hidden rounded-3xl border border-emerald-900/10 bg-emerald-50/55 p-6 shadow-[0_20px_60px_-40px_rgba(0,0,0,0.35)] sm:p-8">
              {/* soft glow */}
              <div className="pointer-events-none absolute -left-20 -top-20 h-60 w-60 rounded-full bg-emerald-200/30 blur-3xl" />

              <div className="relative">
                <div className="flex items-start gap-4">
                  <div className="flex-1">
                    <div className="flex items-center space-x-4">
                      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-200/60">
                        <HiOutlineTruck className="h-7 w-7 text-emerald-800" />
                      </div>
                      <h3 className="text-2xl font-extrabold tracking-tight text-[#2B241D] sm:text-3xl">
                        {c.transport}
                      </h3>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-emerald-900/70 sm:text-base">
                      {c.transportText}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-4 py-2 text-sm font-medium text-emerald-900/80 ring-1 ring-emerald-900/10">
                        <HiOutlineLocationMarker className="h-4 w-4" />
                        {c.airport}
                      </span>

                      {/* UPDATED label + icon */}
                      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-4 py-2 text-sm font-medium text-emerald-900/80 ring-1 ring-emerald-900/10">
                        <HiOutlineHome className="h-4 w-4" />
                        {c.pickups}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleAskTransportation}
                      className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-900/15 bg-white/70 px-5 py-3 text-sm font-semibold text-emerald-900 shadow-sm transition-all duration-300 hover:bg-white hover:scale-105 hover:shadow-md"
                    >
                      <HiOutlinePhone className="h-5 w-5" />
                      {c.ask}
                    </button>
                  </div>
                </div>
              </div>
            </article>

            {/* Card 2 */}
            <article className="relative overflow-hidden rounded-3xl border border-orange-900/10 bg-orange-50/55 p-6 shadow-[0_20px_60px_-40px_rgba(0,0,0,0.35)] sm:p-8">
              {/* soft glow */}
              <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-orange-200/30 blur-3xl" />

              <div className="relative">
                <div className="flex items-start gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-4">
                      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-orange-200/60">
                        <FiCoffee className="h-7 w-7 text-orange-700" />
                      </div>
                      <h3 className="text-2xl font-extrabold tracking-tight text-[#2B241D] sm:text-3xl">
                        {c.food}
                      </h3>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-emerald-900/70 sm:text-base">
                      {c.foodText}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <span className="inline-flex items-center gap-2 rounded-full bg-orange-100 px-4 py-2 text-sm font-medium text-orange-900/80 ring-1 ring-orange-900/10">
                        <FiStar className="h-4 w-4" />
                        {c.local}
                      </span>
                      <span className="inline-flex items-center gap-2 rounded-full bg-orange-100 px-4 py-2 text-sm font-medium text-orange-900/80 ring-1 ring-orange-900/10">
                        <HiOutlineShieldCheck className="h-4 w-4" />
                        {c.family}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleAskFood}
                      className="mt-6 inline-flex items-center gap-2 rounded-full border border-orange-900/15 bg-white/70 px-5 py-3 text-sm font-semibold text-orange-800 shadow-sm transition-all duration-300 hover:bg-white hover:scale-105 hover:shadow-md"
                    >
                      <HiOutlinePhone className="h-5 w-5" />
                      {c.ask}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
        {/* Title */}
        <div className="text-center mt-16">
          <h2 className="text-center text-4xl font-extrabold tracking-tight text-[#2B241D] sm:text-5xl lg:text-6xl">
            {c.stays}
          </h2>

          <div className="mx-auto mt-6 h-1 w-20 rounded-full bg-emerald-900/20" />
        </div>


        <StaysCarouselGrid />


      </section>
      <Footer />
    </div>
  );
}
