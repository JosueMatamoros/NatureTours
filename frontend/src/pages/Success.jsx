import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getPaymentById, savePaymentPreferences } from "../../services/payments.api";
import { sendReceiptEmail } from "../../services/email.api";
import {
  FiAlertCircle,
  FiArrowLeft,
  FiArrowRight,
  FiCalendar,
  FiCheck,
  FiChevronDown,
  FiClock,
  FiCopy,
  FiFileText,
  FiInfo,
  FiMail,
  FiMapPin,
  FiUsers,
} from "react-icons/fi";
import ReceiptPDF from "../components/payment/ReceiptPDF";
import { trackPurchase } from "../utils/analytics";
import { useLang, useDocumentLang, usePaths, localeOf } from "../i18n/lang";
import { formatTime, guestsText, plural } from "../i18n/format";
import { TOURS } from "../data/tours";

const UI = {
  en: {
    loadFailed: "We couldn't load your confirmation",
    chargedSafe: "If you were charged, your booking is safe. Check your email or contact us on WhatsApp.",
    home: "Back to home", date: "Date", time: "Time", guests: "Guests",
    hello: (n) => (n ? `Pura vida, ${n}!` : "Pura vida!"), booked: "You're booked!", onItsWay: "Your confirmation is on its way to your email.",
    yourBooking: "Your booking", confirmed: "Confirmed",
    last: "A couple of last details", lastSub: "Optional. They help your guide prepare.",
    tourLang: "Tour language", enHint: "Default", esHint: "Spanish",
    esNote: <>Spanish will be the <strong>main language</strong> of your tour. Your guide may speak limited English.</>,
    notes: "Anything we should know?", notesPh: "Description", viewReceipt: "View my receipt",
    saving: "Saving…", saved: "Saved", notSaved: "Not saved",
    back: "Back", due: "Due on tour day", payAtCheckin: "Pay at check-in", paidOnline: "Paid online", paidFull: "Paid in full",
    payDetails: "Payment details", tourTotal: "Tour total", depositPaid: "Deposit paid (20%)",
    before: "Before you come", early: <>Arrive <strong className="text-[#2B241D]">15 minutes early</strong> to check in.</>,
    inSpanish: <>Your tour will be in <strong className="text-[#2B241D]">Spanish</strong>.</>,
    reference: "Reference", bookingId: "Booking ID", copyId: "Copy booking ID", loadingAria: "Loading your confirmation",
  },
  es: {
    loadFailed: "No pudimos cargar tu confirmación",
    chargedSafe: "Si ya se te cobró, tu reserva está segura. Revisa tu correo o escríbenos por WhatsApp.",
    home: "Volver al inicio", date: "Fecha", time: "Hora", guests: "Personas",
    hello: (n) => (n ? `¡Pura vida, ${n}!` : "¡Pura vida!"), booked: "¡Tu reserva está lista!", onItsWay: "Tu confirmación va en camino a tu correo.",
    yourBooking: "Tu reserva", confirmed: "Confirmada",
    last: "Un par de detalles finales", lastSub: "Opcional. Le ayudan a tu guía a prepararse.",
    tourLang: "Idioma del tour", enHint: "Inglés", esHint: "Sugerido",
    esNote: <>El <strong>español</strong> será el idioma principal de tu tour.</>,
    notes: "¿Algo que debamos saber?", notesPh: "Por ejemplo: alergias, edades, si alguien nunca ha montado…", viewReceipt: "Ver mi recibo",
    saving: "Guardando…", saved: "Guardado", notSaved: "No se guardó",
    back: "Volver", due: "Por pagar el día del tour", payAtCheckin: "Se paga al llegar", paidOnline: "Pagado en línea", paidFull: "Pagado por completo",
    payDetails: "Detalle del pago", tourTotal: "Total del tour", depositPaid: "Adelanto pagado (20%)",
    before: "Antes de venir", early: <>Llega <strong className="text-[#2B241D]">15 minutos antes</strong> para registrarte.</>,
    inSpanish: <>Tu tour será en <strong className="text-[#2B241D]">español</strong>.</>,
    reference: "Referencia", bookingId: "ID de reserva", copyId: "Copiar el ID de reserva", loadingAria: "Cargando tu confirmación",
  },
};

const useUI = () => UI[useLang()];

/** Nombre del tour en el idioma de la página (el servidor lo manda en inglés). */
const tourName = (tour, lang) =>
  lang === "es" ? (isNight(tour) ? TOURS[1].es.name : TOURS[2].es.name) : tour;

/* ───────────── utilidades ───────────── */

const money = (n) => `$${Number(n || 0).toFixed(2)}`;
const dateShort = (d, lang) =>
  new Date(d).toLocaleDateString(localeOf(lang), { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const time12 = (hhmm, lang) => formatTime(String(hhmm || "").slice(0, 5), lang);
function guests(r, lang) {
  const a = Number(r.adults ?? 0), c = Number(r.children ?? 0), b = Number(r.babies ?? 0);
  if (a + c + b === 0) return plural(r.personas, "guest", lang);
  return guestsText({ adults: a, children: c, babies: b }, lang);
}
const isNight = (tour) => /night/i.test(tour || "");
const tourImage = (tour) => (isNight(tour) ? "/tours/AgalychnisCallidryas.webp" : "/tours/horsebackCoverMobile.webp");

/**
 * Después de pagar: primero "últimos detalles" (idioma del tour y
 * observaciones, ambos opcionales) y desde ahí el recibo (?view=receipt).
 */
export default function Success() {
  const { paymentId } = useParams();
  const lang = useDocumentLang();
  const ui = UI[lang];
  const P = usePaths();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "receipt" ? "receipt" : "details";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const emailSentRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await getPaymentById(paymentId);
        const data = res?.data ?? res;
        if (!data?.ok || !data?.receipt) throw new Error(data?.message || ui.loadFailed);
        if (!cancelled) setReceipt(data.receipt);
      } catch (e) {
        if (!cancelled) setError(lang === "es" ? ui.loadFailed : e?.response?.data?.message || e?.message || ui.loadFailed);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [paymentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Conversión para Google Analytics / Google Ads (una vez por pago).
  useEffect(() => {
    if (receipt) trackPurchase(paymentId, receipt);
  }, [receipt, paymentId]);

  // Correo de confirmación automático al cargar el recibo.
  useEffect(() => {
    if (receipt && !emailSentRef.current) {
      emailSentRef.current = true;
      sendReceiptEmail(receipt, receipt.reservaId).catch((err) => console.error("Error sending receipt email:", err));
    }
  }, [receipt]);

  useEffect(() => { window.scrollTo(0, 0); }, [view]);

  if (loading) return <LoadingSkeleton />;

  if (error || !receipt) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#FBF9F4] px-5">
        <div role="alert" className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-[0_10px_40px_-15px_rgba(43,36,29,0.25)] ring-1 ring-[#2B241D]/5">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50">
            <FiAlertCircle aria-hidden="true" className="h-6 w-6 text-red-600" />
          </span>
          <p className="mt-4 text-sm text-[#2B241D]">{error || ui.loadFailed}</p>
          <p className="mt-1 text-xs text-[#6A6259]">{ui.chargedSafe}</p>
          <Link to={P.home} className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-[#2f4a2f] px-6 text-sm font-bold text-white">
            {ui.home}
          </Link>
        </div>
      </main>
    );
  }

  return view === "receipt" ? (
    <Receipt receipt={receipt} onBack={() => setParams({})} />
  ) : (
    <LastDetails paymentId={paymentId} receipt={receipt} onReceipt={() => setParams({ view: "receipt" })} />
  );
}

/* ───────────── Encabezado con foto (compartido) ───────────── */

function PhotoHero({ tour, eyebrow, title, subtitle }) {
  return (
    <header className="relative isolate overflow-hidden bg-[#2f4a2f] px-5 pb-24 pt-12 text-center text-white sm:pt-16">
      <img
        src={tourImage(tour)}
        alt=""
        aria-hidden="true"
        width="900"
        height="600"
        className="absolute inset-0 -z-10 h-full w-full object-cover opacity-45"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-b from-[#1f321f]/60 via-[#2f4a2f]/70 to-[#2f4a2f]" />
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white text-[#2f4a2f] shadow-lg ring-8 ring-white/15 motion-safe:animate-[pop_420ms_cubic-bezier(.2,.9,.3,1.3)_both]">
        <FiCheck aria-hidden="true" className="h-8 w-8" strokeWidth={3} />
      </span>
      <p className="mt-5 font-caveat text-2xl text-[#E9D8A6]">{eyebrow}</p>
      <h1 className="mt-1 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{title}</h1>
      {subtitle && <p className="mx-auto mt-3 max-w-sm text-sm text-white/80">{subtitle}</p>}
      <style>{`@keyframes pop{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}`}</style>
    </header>
  );
}

function Facts({ receipt }) {
  const lang = useLang();
  const ui = UI[lang];
  return (
    <dl className="grid grid-cols-3 divide-x divide-[#2B241D]/8 text-center">
      <Fact icon={FiCalendar} label={ui.date} value={dateShort(receipt.fecha, lang)} />
      <Fact icon={FiClock} label={ui.time} value={time12(receipt.hora, lang)} />
      <Fact icon={FiUsers} label={ui.guests} value={guests(receipt, lang)} />
    </dl>
  );
}

function Fact({ icon: Icon, label, value }) {
  return (
    <div className="px-2 py-4">
      <dt className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6259]">
        <Icon aria-hidden="true" className="h-3.5 w-3.5 text-[#3d5a3d]" /> {label}
      </dt>
      <dd className="mt-1 text-sm font-bold leading-snug text-[#2B241D]">{value}</dd>
    </div>
  );
}

const card = "rounded-3xl bg-white shadow-[0_12px_40px_-18px_rgba(43,36,29,0.3)] ring-1 ring-[#2B241D]/5";

/* ───────────── Últimos detalles (idioma + observaciones) ───────────── */

function LastDetails({ paymentId, receipt, onReceipt }) {
  const lang = useLang();
  const ui = UI[lang];
  const P = usePaths();
  // Quien reservó en español arranca con el tour en español (lo puede cambiar).
  const [language, setLanguage] = useState(receipt.tourLanguage || (lang === "es" ? "es" : "en"));
  const [notes, setNotes] = useState(receipt.guestNotes || "");
  const [state, setState] = useState("idle"); // idle | saving | saved | error
  const lastSaved = useRef({ language: receipt.tourLanguage || "en", notes: receipt.guestNotes || "" });
  const timer = useRef(null);

  async function save(next) {
    const body = {};
    if (next.language !== lastSaved.current.language) body.language = next.language;
    if (next.notes.trim() !== lastSaved.current.notes.trim()) body.notes = next.notes;
    if (!Object.keys(body).length) return;
    setState("saving");
    try {
      await savePaymentPreferences(paymentId, body);
      lastSaved.current = { language: next.language, notes: next.notes };
      setState("saved");
    } catch {
      setState("error");
    }
  }

  function chooseLanguage(l) {
    setLanguage(l);
    save({ language: l, notes });
  }

  function changeNotes(v) {
    setNotes(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save({ language, notes: v }), 900);
  }

  // Al salir con un botón, guarda lo que falte (sin bloquear si falla).
  async function flush() {
    clearTimeout(timer.current);
    await save({ language, notes });
  }

  // …y eso se guarda de una vez (solo si todavía no había elegido idioma).
  const autoSpanish = useRef(false);
  useEffect(() => {
    if (lang !== "es" || receipt.tourLanguage || autoSpanish.current) return;
    autoSpanish.current = true;
    Promise.resolve().then(() => save({ language: "es", notes }));
  }, [lang, receipt.tourLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = (receipt.customerName || "").trim().split(/\s+/)[0];

  return (
    <main className="min-h-dvh bg-[#FBF9F4] pb-12">
      <PhotoHero
        tour={receipt.tour}
        eyebrow={ui.hello(first)}
        title={ui.booked}
        subtitle={<><FiMail aria-hidden="true" className="mr-1 inline h-4 w-4 -translate-y-px" />{ui.onItsWay}</>}
      />

      <div className="relative mx-auto -mt-16 max-w-lg space-y-5 px-4">
        {/* Resumen de la reserva */}
        <section className={card + " overflow-hidden"} aria-label={ui.yourBooking}>
          <div className="flex items-center gap-3 px-5 pt-5">
            <img src={tourImage(receipt.tour)} alt="" aria-hidden="true" width="56" height="56" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#3d5a3d]">{ui.confirmed}</p>
              <h2 className="truncate text-lg font-bold text-[#2B241D]">{tourName(receipt.tour, lang)}</h2>
              <p className="text-sm text-[#6A6259]">La Fortuna, Costa Rica</p>
            </div>
          </div>
          <div className="mt-4 border-t border-[#2B241D]/8">
            <Facts receipt={receipt} />
          </div>
        </section>

        {/* Últimos detalles */}
        <section className={card + " p-5 sm:p-6"} aria-labelledby="last-details">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="last-details" className="text-lg font-bold text-[#2B241D]">{ui.last}</h2>
              <p className="mt-0.5 text-sm text-[#6A6259]">{ui.lastSub}</p>
            </div>
            <SaveState state={state} />
          </div>

          <fieldset className="mt-6">
            <legend className="text-sm font-bold text-[#2B241D]">{ui.tourLang}</legend>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <LangOption flag={<FlagUS />} label="English" hint={ui.enHint} active={language === "en"} onClick={() => chooseLanguage("en")} />
              <LangOption flag={<FlagES />} label="Español" hint={ui.esHint} active={language === "es"} onClick={() => chooseLanguage("es")} />
            </div>
            <div
              className={`grid transition-all duration-300 ease-out ${language === "es" ? "mt-3 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
              aria-live="polite"
            >
              <div className="overflow-hidden">
                <p className="flex gap-2.5 rounded-2xl bg-amber-50 p-3.5 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
                  <FiInfo aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{ui.esNote}</span>
                </p>
              </div>
            </div>
          </fieldset>

          <div className="mt-7">
            <label htmlFor="notes" className="text-sm font-bold text-[#2B241D]">{ui.notes}</label>
            <textarea
              id="notes"
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => changeNotes(e.target.value)}
              onBlur={flush}
              placeholder={ui.notesPh}
              className="mt-3 w-full resize-none rounded-2xl border-0 bg-[#F5F2EA] p-4 text-base leading-relaxed text-[#2B241D] ring-1 ring-transparent transition placeholder:text-[#6A6259]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3d5a3d]"
            />
          </div>
        </section>

        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={async () => { await flush(); onReceipt(); }}
            className="group flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#2f4a2f] px-6 text-base font-bold text-white shadow-[0_10px_24px_-10px_rgba(47,74,47,0.8)] transition hover:bg-[#263d26] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f4a2f]"
          >
            <FiFileText aria-hidden="true" className="h-5 w-5" /> {ui.viewReceipt}
            <FiArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
          <Link
            to={P.home}
            onClick={flush}
            className="flex min-h-12 w-full items-center justify-center rounded-full text-sm font-bold text-[#3d5a3d] transition hover:bg-[#3d5a3d]/8"
          >
            {ui.home}
          </Link>
        </div>
      </div>
    </main>
  );
}

function LangOption({ flag, label, hint, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl p-3 text-left transition duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3d5a3d] ${
        active ? "bg-[#3d5a3d]/8 ring-2 ring-[#3d5a3d]" : "bg-[#F5F2EA] ring-1 ring-transparent hover:ring-[#2B241D]/15"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-10 w-10 shrink-0 overflow-hidden rounded-full ring-2 ring-offset-2 transition ${active ? "ring-[#3d5a3d] ring-offset-[#eef1ea]" : "ring-transparent ring-offset-transparent"}`}
      >
        {flag}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-[#2B241D]">{label}</span>
        <span className="block text-xs text-[#6A6259]">{hint}</span>
      </span>
      {active && (
        <span className="absolute right-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full bg-[#3d5a3d] text-white">
          <FiCheck aria-hidden="true" className="h-3 w-3" strokeWidth={3.5} />
        </span>
      )}
    </button>
  );
}

/* Banderas en SVG: los emoji de bandera no se ven en Windows (salen «US», «ES»). */
function FlagUS() {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full">
      <rect width="40" height="40" fill="#fff" />
      {[0, 2, 4, 6, 8, 10, 12].map((i) => <rect key={i} y={(i * 40) / 13} width="40" height={40 / 13} fill="#B22234" />)}
      <rect width="20" height={(40 / 13) * 7} fill="#3C3B6E" />
      {[[4, 4], [10, 4], [16, 4], [7, 9], [13, 9], [4, 14], [10, 14], [16, 14], [7, 19], [13, 19]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="#fff" />
      ))}
    </svg>
  );
}

function FlagES() {
  return (
    <svg viewBox="0 0 40 40" className="h-full w-full">
      <rect width="40" height="40" fill="#AA151B" />
      <rect y="10" width="40" height="20" fill="#F1BF00" />
    </svg>
  );
}

function SaveState({ state }) {
  const ui = useUI();
  const txt = { saving: ui.saving, saved: ui.saved, error: ui.notSaved }[state];
  return (
    <span aria-live="polite" className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition-opacity ${txt ? "opacity-100" : "opacity-0"} ${state === "error" ? "bg-red-50 text-red-700" : "bg-[#3d5a3d]/8 text-[#3d5a3d]"}`}>
      {state === "saved" && <FiCheck aria-hidden="true" className="mr-0.5 inline h-3 w-3 -translate-y-px" strokeWidth={3} />}
      {txt || "·"}
    </span>
  );
}

/* ───────────── Recibo ───────────── */

function Receipt({ receipt, onBack }) {
  const lang = useLang();
  const ui = UI[lang];
  const P = usePaths();
  const subtotal = Number.isFinite(Number(receipt.subtotal))
    ? Number(receipt.subtotal)
    : Number(receipt.pricePerPerson) * receipt.personas;
  const paid = Number(receipt.amount);
  const deposit = receipt.mode === "deposit";
  const balance = Math.max(0, Math.round((subtotal - paid) * 100) / 100);
  const [copied, setCopied] = useState(false);

  function copyId() {
    navigator.clipboard?.writeText(receipt.reservaId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }, () => {});
  }

  return (
    <main className="min-h-dvh bg-[#FBF9F4] pb-12">
      <div className="mx-auto max-w-lg px-4 pt-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-bold text-[#3d5a3d] transition hover:bg-[#3d5a3d]/8 print:hidden"
        >
          <FiArrowLeft aria-hidden="true" /> {ui.back}
        </button>

        <article className={card + " mt-3 overflow-hidden"}>
          {/* Foto + estado */}
          <div className="relative h-32 overflow-hidden bg-[#2f4a2f]">
            <img src={tourImage(receipt.tour)} alt="" aria-hidden="true" width="900" height="300" className="h-full w-full object-cover opacity-70" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#2f4a2f] via-[#2f4a2f]/40 to-transparent" />
            <div className="absolute inset-x-5 bottom-4 text-white">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.08em] text-[#2f4a2f]">
                <FiCheck aria-hidden="true" className="h-3 w-3" strokeWidth={3.5} /> {ui.confirmed}
              </p>
              <h1 className="mt-2 text-xl font-bold leading-tight">{tourName(receipt.tour, lang)}</h1>
            </div>
          </div>

          <div className="border-b border-[#2B241D]/8">
            <Facts receipt={receipt} />
          </div>

          {/* Lo más importante: cuánto falta (o que ya está pagado) */}
          {deposit && balance > 0 ? (
            <div className="bg-amber-50 px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#2B241D]">{ui.due}</p>
                  <p className="text-xs text-amber-900">{ui.payAtCheckin}</p>
                </div>
                <p className="text-3xl font-bold tabular-nums tracking-tight text-[#2B241D]">{money(balance)}</p>
              </div>
              <p className="mt-2 text-right text-xs text-[#6A6259]">
                {ui.paidOnline} <span className="font-bold tabular-nums text-[#2B241D]">{money(paid)}</span>
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 bg-[#3d5a3d]/6 px-5 py-4">
              <p className="flex items-center gap-2 text-sm font-bold text-[#2B241D]">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#3d5a3d] text-white"><FiCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} /></span>
                {ui.paidFull}
              </p>
              <p className="text-xl font-bold tabular-nums text-[#2B241D]">{money(paid)}</p>
            </div>
          )}

          {/* Lo demás, plegado */}
          <div className="divide-y divide-[#2B241D]/8 border-t border-[#2B241D]/8">
            <Fold title={ui.payDetails}>
              <dl className="space-y-2 text-sm">
                <Line label={ui.tourTotal} value={money(subtotal)} />
                <Line label={deposit ? ui.depositPaid : ui.paidOnline} value={money(paid)} strong />
                {deposit && balance > 0 && <Line label={ui.due} value={money(balance)} strong />}
              </dl>
            </Fold>
            <Fold title={ui.before} defaultOpen>
              <ul className="space-y-2.5 text-sm leading-relaxed text-[#6A6259]">
                <li className="flex gap-2.5">
                  <FiClock aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0 text-[#3d5a3d]" />
                  <span>{ui.early}</span>
                </li>
                <li className="flex gap-2.5">
                  <FiMapPin aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0 text-[#3d5a3d]" />
                  <span>Nature Tour · La Fortuna, Costa Rica</span>
                </li>
                {receipt.tourLanguage === "es" && (
                  <li className="flex gap-2.5">
                    <FiInfo aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0 text-[#3d5a3d]" />
                    <span>{ui.inSpanish}</span>
                  </li>
                )}
              </ul>
            </Fold>
            <Fold title={ui.reference}>
              <dl className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#6A6259]">{ui.bookingId}</dt>
                  <dd>
                    <button type="button" onClick={copyId} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#F5F2EA] px-2 font-mono text-xs text-[#2B241D] transition hover:bg-[#ECE7DA]" aria-label={ui.copyId}>
                      {receipt.reservaId.slice(0, 8).toUpperCase()}
                      {copied ? <FiCheck aria-hidden="true" className="h-3.5 w-3.5 text-[#3d5a3d]" /> : <FiCopy aria-hidden="true" className="h-3.5 w-3.5 text-[#6A6259]" />}
                    </button>
                  </dd>
                </div>
                {receipt.paypalCaptureId && <Line label="PayPal" value={<span className="font-mono text-xs">{receipt.paypalCaptureId}</span>} />}
              </dl>
              <p className="mt-3 break-all font-mono text-[11px] text-[#6A6259]">{receipt.reservaId}</p>
            </Fold>
          </div>
        </article>

        <div className="mt-6 space-y-3 print:hidden">
          <div className="[&>button]:min-h-14 [&>button]:rounded-full [&>button]:bg-[#2f4a2f] [&>button]:text-base [&>button]:shadow-[0_10px_24px_-10px_rgba(47,74,47,0.8)]">
            <ReceiptPDF receipt={receipt} />
          </div>
          <Link to={P.home} className="flex min-h-12 w-full items-center justify-center rounded-full text-sm font-bold text-[#3d5a3d] transition hover:bg-[#3d5a3d]/8">
            {ui.home}
          </Link>
        </div>
      </div>
    </main>
  );
}

function Fold({ title, children, defaultOpen = false }) {
  return (
    <details className="group" open={defaultOpen}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-sm font-bold text-[#2B241D] transition-colors hover:bg-[#FBF9F4] [&::-webkit-details-marker]:hidden">
        {title}
        <FiChevronDown aria-hidden="true" className="h-4 w-4 text-[#6A6259] transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-4">{children}</div>
    </details>
  );
}

function Line({ label, value, strong }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={strong ? "font-bold text-[#2B241D]" : "text-[#6A6259]"}>{label}</dt>
      <dd className="text-right font-bold tabular-nums text-[#2B241D]">{value}</dd>
    </div>
  );
}

function LoadingSkeleton() {
  const ui = useUI();
  return (
    <main className="min-h-dvh bg-[#FBF9F4]" aria-busy="true" aria-label={ui.loadingAria}>
      <div className="h-64 bg-[#2f4a2f]" />
      <div className="mx-auto -mt-16 max-w-lg space-y-5 px-4">
        <div className={card + " h-40 motion-safe:animate-pulse"} />
        <div className={card + " h-72 motion-safe:animate-pulse"} />
      </div>
    </main>
  );
}
