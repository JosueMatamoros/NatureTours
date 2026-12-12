import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePaths, useLang } from "../i18n/lang";
import { FiArrowRight } from "react-icons/fi";
import Navbar from "../components/home/Navbar";
import Footer from "../components/home/Footer";
import HeroSection from "../sections/HeroSection";
import ToursSection from "../sections/ToursSection";
import AboutUsSection from "../sections/AboutUsSection";
import MapSection from "../sections/MapSection";
import FAQSection from "../sections/FAQSection";
import WhatsAppButton from "../components/ui/WhatsAppButton";
import TourImagesBento from "../components/tour/TourImagesBento";
import HorsesSection from "../sections/HorsesSection";
import { usePageSEO } from "../hooks/useSEO";
import InstagramSection from "../sections/InstagramSection";
import RatingsSection from "../sections/RatingsSection";
import Reveal from "../components/ui/Reveal";

export default function Home() {
  const navigate = useNavigate();
  const P = usePaths();
  const es = useLang() === "es";
  usePageSEO("home");

  return (
    <div
      className="min-h-dvh w-full overflow-x-hidden"
    >
      <Navbar variant="overlay" />
      <HeroSection />
      <Reveal><ToursSection /></Reveal>
       <Reveal><InstagramSection /></Reveal>
      <Reveal><RatingsSection /></Reveal>
      <Reveal><TourImagesBento
        images={[
          "/tours/bento/group-cheering.webp",
          "/tours/bento/buffalo-hug.webp",
          "/tours/bento/couple-river.webp",
          "/tours/bento/guide-trail.webp",
          "/tours/bento/kids-river.webp",
          "/tours/bento/buffalo-selfie.webp",
        ]}
        mobileImages={[
          "/photos/img-9966.webp",
          "/photos/img-3309.webp",
          "/photos/img-2908.webp",
          "/photos/img-8923.webp",
          "/photos/img-3339.webp",
          "/photos/img-9968.webp",
        ]}
      /></Reveal>
      <div className="w-full  flex justify-center sm:-mt-8">
        <Link
          to={P.horseback}
          className="it rounded-xl border border-emerald-700 px-5 py-2.5 text-sm font-semibold text-emerald-700 transition-all duration-300 hover:bg-emerald-50 hover:scale-105 inline-flex items-center gap-2"
        >
          {es ? "Más sobre nuestra cabalgata" : "More about our horseback riding tour"}
          <FiArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <Reveal><AboutUsSection /></Reveal>
      <Reveal><HorsesSection limit={3} /></Reveal>
      <div className="w-full  flex justify-center mt-4">
        <button
          type="button"
          onClick={() => navigate(`${P.about}#horses`)}
          className="it rounded-xl border border-emerald-700 px-5 py-2.5 text-sm font-semibold text-emerald-700 transition-all duration-300 hover:bg-emerald-50 hover:scale-105 inline-flex items-center gap-2"
        >
          {es ? "Conoce a nuestros caballos" : "Know more about our horses"}
          <FiArrowRight className="h-4 w-4" />
        </button>
      </div>

      <Reveal><MapSection /></Reveal>
      <Reveal><FAQSection /></Reveal>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
