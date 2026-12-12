// src/pages/SpecialLinkPage.jsx
// Página pública de un link especial: /link/:linkId
// Tour, fecha, horario, pasajeros y monto vienen fijos desde el admin;
// el cliente solo confirma y pasa al pago.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FiCalendar, FiClock, FiUsers, FiCheckCircle } from "react-icons/fi";
import { FiLink2 } from "react-icons/fi";
import { TOURS, localizeTour } from "../data/tours";
import LanguageToggle from "../components/home/LanguageToggle";
import { useDocumentLang, useFlow, usePaths } from "../i18n/lang";
import { formatDateLong, formatTime, guestsText } from "../i18n/format";

const UI = {
  en: {
    expired: "This payment link has expired",
    expiredText: "For your security, payment links are valid for 7 days. If you still want to book or review your reservation, please contact us and we'll gladly send you a new link.",
    visit: "Visit our website", expiredWa: "Hello, my payment link expired. Could you send me a new one?",
    createFailed: "Could not create the booking.",
    title: "Your private booking link", reserved: "Reserved for you", price: "Tour price", fee: "PayPal processing fee",
    paid: "This booking is already paid", creating: "Creating booking...", cont: "Continue to payment",
    deposit: "You can pay in full or a 20% deposit on the next step", wa: "Hello, I have a question about my booking link.",
  },
  es: {
    expired: "Este link de pago venció",
    expiredText: "Por tu seguridad, los links de pago valen por 7 días. Si todavía quieres reservar o revisar tu reserva, escríbenos y con gusto te enviamos uno nuevo.",
    visit: "Visitar nuestro sitio", expiredWa: "Hola, mi link de pago venció. ¿Me pueden enviar uno nuevo?",
    createFailed: "No se pudo crear la reserva.",
    title: "Tu link privado de reserva", reserved: "Reservado para ti", price: "Precio del tour", fee: "Comisión de PayPal",
    paid: "Esta reserva ya está pagada", creating: "Creando la reserva...", cont: "Continuar al pago",
    deposit: "En el siguiente paso puedes pagar todo o un adelanto del 20%", wa: "Hola, tengo una pregunta sobre mi link de reserva.",
  },
};
import TourOverviewCard from "../components/checkout/TourOverviewCard";
import WhatsAppButton from "../components/ui/WhatsAppButton";
import { getSpecialLink, bookSpecialLink } from "../../services/special-links.api";

const fmt = (n) => `$${Number(n ?? 0).toFixed(2)}`;

// Link vencido (pasó la semana), desactivado o inexistente: un solo mensaje.
function LinkExpired() {
  const lang = useDocumentLang();
  const ui = UI[lang];
  const P = usePaths();
  return (
    <main className="flex min-h-screen items-center justify-center bg-linear-to-b from-emerald-50 via-white to-white px-6 py-16">
      <div className="w-full max-w-md rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-[0_20px_50px_rgba(15,23,42,0.06)]">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-amber-50 text-amber-600">
          <FiLink2 className="h-8 w-8" />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.25em] text-emerald-600">Nature Tours La Fortuna</p>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">{ui.expired}</h1>
        <p className="mt-3 text-sm leading-relaxed text-gray-600">
          {ui.expiredText}
        </p>
        <a href={P.home} className="mt-6 inline-block rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700">
          {ui.visit}
        </a>
      </div>
      <WhatsAppButton message={ui.expiredWa} />
    </main>
  );
}

export default function SpecialLinkPage() {
  const { linkId } = useParams();
  const navigate = useNavigate();
  const lang = useDocumentLang();
  const ui = UI[lang];
  const flow = useFlow();

  const [link, setLink] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getSpecialLink(linkId);
        if (!data?.ok || !data?.link) throw new Error("Link inválido");
        if (!cancelled) setLink(data.link);
      } catch (e) {
        console.error("Error loading special link:", e);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [linkId]);

  async function handleContinue() {
    setError("");
    try {
      setBooking(true);
      const data = await bookSpecialLink(linkId);
      if (!data?.id) throw new Error(ui.createFailed);
      navigate(flow("payment", data.id), { state: { backTo: flow("link", linkId) } });
    } catch (e) {
      setError(lang === "es" ? ui.createFailed : e?.message || ui.createFailed);
    } finally {
      setBooking(false);
    }
  }

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
      </div>
    );
  }

  if (notFound || !link) return <LinkExpired />;

  const tour = localizeTour(TOURS[link.tourId], lang);

  return (
    <div>
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
            Nature Tours La Fortuna
          </p>
          <h1 className="text-xl font-bold text-gray-900 md:text-2xl">
            {ui.title}
          </h1>
          </div>
          <LanguageToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-5 md:flex md:space-x-6">
        {tour && <TourOverviewCard tour={tour} />}

        <aside className="mt-4 h-fit w-full rounded-2xl border border-gray-200 bg-white shadow-sm md:mt-0 md:max-w-sm">
          <div className="border-b border-gray-100 px-6 pt-5 pb-3">
            <h3 className="text-lg font-semibold text-gray-900">
              {tour?.name ?? link.tourName}
            </h3>
            <p className="text-xs text-gray-500">{ui.reserved}</p>
          </div>

          <div className="space-y-5 px-6 py-6">
            <ul className="space-y-3 text-sm text-gray-700">
              <li className="flex items-center gap-3">
                <FiCalendar className="h-4 w-4 text-emerald-600" />
                {formatDateLong(link.tourDate, lang)}
              </li>
              <li className="flex items-center gap-3">
                <FiClock className="h-4 w-4 text-emerald-600" />
                {formatTime(link.startTime, lang)}
              </li>
              <li className="flex items-center gap-3">
                <FiUsers className="h-4 w-4 text-emerald-600" />
                {guestsText(link, lang)}
              </li>
            </ul>

            <section className="rounded-xl bg-gray-50 px-4 py-4 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>{ui.price}</span>
                <span className="font-medium text-gray-900">{fmt(link.subtotal)}</span>
              </div>
              <div className="mt-2 flex justify-between text-gray-600">
                <span>{ui.fee}</span>
                <span className="font-medium text-gray-900">{fmt(link.fee)}</span>
              </div>
              <div className="mt-3 flex justify-between border-t border-gray-200 pt-3 text-base font-semibold">
                <span className="text-gray-900">Total</span>
                <span className="text-emerald-600">{fmt(link.total)}</span>
              </div>
            </section>

            {link.used ? (
              <p className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 py-3 text-sm font-semibold text-emerald-700">
                <FiCheckCircle className="h-4 w-4" />
                {ui.paid}
              </p>
            ) : (
              <button
                type="button"
                disabled={booking}
                onClick={handleContinue}
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {booking ? ui.creating : ui.cont}
              </button>
            )}

            {error ? (
              <p className="text-center text-xs text-red-600">{error}</p>
            ) : (
              !link.used && (
                <p className="text-center text-xs text-gray-400">
                  {ui.deposit}
                </p>
              )
            )}
          </div>
        </aside>
      </div>

      <WhatsAppButton message={ui.wa} />
    </div>
  );
}
