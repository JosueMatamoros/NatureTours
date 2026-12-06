import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getPaymentById, savePaymentPreferences } from "../../services/payments.api";
import { sendReceiptEmail } from "../../services/email.api";
import {
  FiArrowLeft,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiFileText,
  FiHome,
  FiMessageSquare,
  FiUsers,
} from "react-icons/fi";
import ReceiptPDF from "../components/payment/ReceiptPDF";
import { trackPurchase } from "../utils/analytics";

const fmtMoney = (n) => `$${Number(n || 0).toFixed(2)}`;
const fmtDate = (d) =>
  new Date(d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
function fmtTime(hhmm) {
  const [h, m] = String(hhmm || "").slice(0, 5).split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
function peopleText(r) {
  const a = Number(r.adults ?? 0), c = Number(r.children ?? 0), b = Number(r.babies ?? 0);
  if (a + c + b === 0) return `${r.personas} people`;
  return [
    `${a} ${a === 1 ? "adult" : "adults"}`,
    c > 0 && `${c} ${c === 1 ? "child" : "children"}`,
    b > 0 && `${b} ${b === 1 ? "baby" : "babies"}`,
  ].filter(Boolean).join(" · ");
}

/**
 * Después de pagar: primero "últimos detalles" (idioma del tour y
 * observaciones, ambos opcionales) y desde ahí el recibo (?view=receipt).
 */
export default function Success() {
  const { paymentId } = useParams();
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
        if (!data?.ok || !data?.receipt) throw new Error(data?.message || "We couldn't load your confirmation");
        if (!cancelled) setReceipt(data.receipt);
      } catch (e) {
        if (!cancelled) setError(e?.response?.data?.message || e?.message || "We couldn't load your confirmation");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [paymentId]);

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

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center bg-[#f7f5ef] px-6">
        <div className="flex items-center gap-3 text-gray-600">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
          Loading your confirmation…
        </div>
      </main>
    );
  }

  if (error || !receipt) {
    return (
      <main className="min-h-screen grid place-items-center bg-[#f7f5ef] px-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 bg-red-50 p-5">
          <p className="text-sm text-red-700">{error || "We couldn't load your confirmation"}</p>
          <Link to="/" className="mt-4 inline-block rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white">Back to home</Link>
        </div>
      </main>
    );
  }

  return view === "receipt" ? (
    <Receipt receipt={receipt} onBack={() => setParams({}, { replace: false })} />
  ) : (
    <LastDetails paymentId={paymentId} receipt={receipt} onReceipt={() => setParams({ view: "receipt" })} />
  );
}

/* ───────────── Últimos detalles (idioma + observaciones) ───────────── */

function LastDetails({ paymentId, receipt, onReceipt }) {
  const [language, setLanguage] = useState(receipt.tourLanguage || "en");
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

  return (
    <main className="min-h-screen bg-[#f7f5ef] px-5 py-10 sm:py-14">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 ring-8 ring-emerald-50">
            <FiCheckCircle className="h-9 w-9 text-emerald-700" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Your booking is confirmed!</h1>
          <p className="text-gray-600">
            {receipt.tour} · {fmtDate(receipt.fecha)} · {fmtTime(receipt.hora)}
          </p>
          <p className="text-sm text-gray-500">We sent the confirmation to your email.</p>
        </div>

        <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-200 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Last details · optional</p>
            <h2 className="mt-1 text-lg font-semibold text-gray-900">Help us prepare your tour</h2>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-gray-800">Which language would you like for your tour?</p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-gray-100 p-1">
              {[
                { id: "en", label: "English", flag: "🇺🇸" },
                { id: "es", label: "Español", flag: "🇨🇷" },
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => chooseLanguage(o.id)}
                  aria-pressed={language === o.id}
                  className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition ${
                    language === o.id ? "bg-white text-gray-900 shadow-sm ring-1 ring-gray-200" : "text-gray-500 hover:text-gray-700"
                  }`}
                >
                  <span aria-hidden="true">{o.flag}</span> {o.label}
                  {language === o.id && <FiCheck className="text-emerald-700" />}
                </button>
              ))}
            </div>
            {language === "es" ? (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
                Spanish will be the <strong>main language</strong> of your tour. Your guide may speak limited English.
              </p>
            ) : (
              <p className="text-xs text-gray-500">English is the default. Choose Español if your group prefers the tour in Spanish.</p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="notes" className="flex items-center gap-2 text-sm font-semibold text-gray-800">
              <FiMessageSquare className="text-emerald-700" /> Anything we should know?
            </label>
            <textarea
              id="notes"
              rows={4}
              maxLength={1000}
              value={notes}
              onChange={(e) => changeNotes(e.target.value)}
              onBlur={flush}
              placeholder="Allergies, a celebration, mobility needs, riding experience, questions…"
              className="w-full resize-none rounded-2xl border border-gray-200 bg-gray-50 p-3 text-base text-gray-900 placeholder:text-gray-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
            <p className="h-4 text-xs text-gray-500" aria-live="polite">
              {state === "saving" ? "Saving…" : state === "saved" ? "✓ Saved" : state === "error" ? "Couldn't save. Your booking is still confirmed." : ""}
            </p>
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={async () => { await flush(); onReceipt(); }}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#3d5a3d] py-3.5 font-semibold text-white hover:bg-[#2f4a2f]"
          >
            <FiFileText /> View receipt
          </button>
          <Link
            to="/"
            onClick={flush}
            className="flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white py-3.5 font-semibold text-gray-900 hover:bg-gray-50"
          >
            <FiHome /> Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}

/* ───────────── Recibo (más corto) ───────────── */

function Receipt({ receipt, onBack }) {
  const subtotal = Number.isFinite(Number(receipt.subtotal))
    ? Number(receipt.subtotal)
    : Number(receipt.pricePerPerson) * receipt.personas;
  const paid = Number(receipt.amount);
  const deposit = receipt.mode === "deposit";
  const balance = Math.max(0, subtotal - paid);

  return (
    <main className="min-h-screen bg-[#f7f5ef] px-5 py-10 sm:py-14">
      <div className="mx-auto max-w-lg space-y-5">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-gray-900">
          <FiArrowLeft /> Back
        </button>

        <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-gray-200">
          <div className="bg-[#3d5a3d] px-6 py-5 text-white">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-100">
              <FiCheckCircle /> Booking confirmed
            </p>
            <h1 className="mt-1 text-xl font-bold">{receipt.tour}</h1>
          </div>

          <div className="grid grid-cols-3 divide-x divide-gray-100 border-b border-gray-100 text-center">
            <Info icon={FiCalendar} label="Date" value={new Date(receipt.fecha).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })} />
            <Info icon={FiClock} label="Time" value={fmtTime(receipt.hora)} />
            <Info icon={FiUsers} label="Guests" value={peopleText(receipt)} />
          </div>

          <div className="space-y-2.5 px-6 py-5 text-sm">
            <Line label="Tour total" value={fmtMoney(subtotal)} />
            <Line label={deposit ? "Paid today (20% deposit)" : "Paid"} value={fmtMoney(paid)} strong />
            {deposit && balance > 0 && <Line label="Due on tour day" value={fmtMoney(balance)} accent />}
            {receipt.tourLanguage === "es" && <Line label="Tour language" value="Español" />}
          </div>

          <div className="space-y-1 border-t border-dashed border-gray-200 px-6 py-4">
            <p className="text-xs text-gray-500">Booking ID</p>
            <p className="break-all font-mono text-xs text-gray-800">{receipt.reservaId}</p>
            {receipt.paypalCaptureId && <p className="pt-1 font-mono text-xs text-gray-500">PayPal · {receipt.paypalCaptureId}</p>}
          </div>
        </section>

        <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
          Please arrive <strong>15 minutes early</strong> and keep this Booking ID or the PDF to check in.
        </p>

        <div className="space-y-3">
          <ReceiptPDF receipt={receipt} />
          <Link to="/" className="block w-full rounded-xl border border-gray-300 bg-white py-3 text-center font-semibold text-gray-900 hover:bg-gray-50">
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}

function Info({ icon: Icon, label, value }) {
  return (
    <div className="px-2 py-4">
      <p className="flex items-center justify-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-500">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-gray-900">{value}</p>
    </div>
  );
}

function Line({ label, value, strong, accent }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-gray-500">{label}</span>
      <span className={`${strong ? "font-bold text-gray-900" : "font-semibold text-gray-800"} ${accent ? "text-amber-700" : ""}`}>{value}</span>
    </div>
  );
}
