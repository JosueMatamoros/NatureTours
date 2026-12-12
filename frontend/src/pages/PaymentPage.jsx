// src/pages/PaymentPage.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { isPhoneValid } from "../utils/phone";
import { FiLock, FiDollarSign } from "react-icons/fi";
import { TbLogout2 } from "react-icons/tb";

import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useConfirmExit } from "../hooks/useConfirmExit";

import CancellationTermsModal from "../components/ui/CancellationTermsModal";
import ContactForm from "../components/payment/ContactForm";
import OrderSummaryBox from "../components/payment/OrderSummaryBox";
import DepositToggleCard from "../components/payment/DepositToggleCard";
import PaymentPanel from "../components/payment/PaymentPanel";
import HoldSpotCountdown from "../components/payment/HoldSpotCountdown";
import Collapse from "../components/ui/Collapse";
import { getBookingById } from "../../services/bookings.api";
import { createPayment } from "../../services/payments.api";
import CancelBookingModal from "../components/ui/CancelBookingModal";
import { expireBooking } from "../../services/bookings.api";
import TimeoutModal from "../components/ui/TimeoutModal";
import { useDocumentLang, useFlow } from "../i18n/lang";
import { PATHS_BY_LANG } from "../seo/seoData";

const UI = {
  en: {
    loadFailed: "We couldn't load the booking", loading: "Loading booking...",
    title: "Complete Your Booking", secure: "Secure and encrypted payment", exit: "Leave payment",
    contact: "Contact details", contactSub: "Enter your information to receive the confirmation",
    blockedFull: "Complete your details to enable payment", blockedDeposit: "Complete your details to enable the deposit",
    avoidFee: "Prefer to avoid the PayPal fee?",
    avoidFeeText: <>You can make a <span className="font-semibold">partial reservation</span> and pay the remaining balance in cash on the day of the tour. This way, no PayPal fee will be applied.</>,
    depositTitle: "Tour deposit (20%)",
    depositText: (amt) => <>Only the <span className="font-semibold">20%</span> <span className="font-semibold">({amt})</span> will be charged with no additional fees. The remaining balance is paid in cash on the day of the tour.</>,
    depositDesc: "20% deposit",
    summary: "Order summary", summarySub: "Breakdown of your booking",
    agree: "By completing this transaction, you agree to our", terms: "Cancellation Terms",
    savedTitle: "Your payment went through",
    savedText: <>We received your payment but couldn&apos;t show the confirmation. <strong>Please don&apos;t pay again.</strong> Your booking is being confirmed and you&apos;ll get an email shortly.</>,
    savedWa: (id) => `Hi! I paid my booking but didn't see the confirmation. PayPal ID: ${id}`,
    whatsapp: "Message us on WhatsApp",
  },
  es: {
    loadFailed: "No pudimos cargar la reserva", loading: "Cargando la reserva...",
    title: "Completa tu reserva", secure: "Pago seguro y cifrado", exit: "Salir del pago",
    contact: "Datos de contacto", contactSub: "Escribe tus datos para recibir la confirmación",
    blockedFull: "Completa tus datos para habilitar el pago", blockedDeposit: "Completa tus datos para habilitar el adelanto",
    avoidFee: "¿Prefieres no pagar la comisión de PayPal?",
    avoidFeeText: <>Puedes hacer una <span className="font-semibold">reserva con adelanto</span> y pagar el resto en efectivo el día del tour. Así no se aplica la comisión de PayPal.</>,
    depositTitle: "Adelanto del tour (20%)",
    depositText: (amt) => <>Solo se cobra el <span className="font-semibold">20%</span> <span className="font-semibold">({amt})</span>, sin cargos adicionales. El resto se paga en efectivo el día del tour.</>,
    depositDesc: "Adelanto 20%",
    summary: "Resumen del pedido", summarySub: "Detalle de tu reserva",
    agree: "Al completar esta transacción aceptas nuestra", terms: "Política de cancelación",
    savedTitle: "Tu pago se realizó",
    savedText: <>Recibimos tu pago, pero no pudimos mostrar la confirmación. <strong>Por favor no pagues otra vez.</strong> Tu reserva se está confirmando y en un momento te llega un correo.</>,
    savedWa: (id) => `¡Hola! Pagué mi reserva pero no vi la confirmación. ID de PayPal: ${id}`,
    whatsapp: "Escríbenos por WhatsApp",
  },
};

const HOLD_WINDOW_MS = 20 * 60 * 1000;

export default function PaymentPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const lang = useDocumentLang();
  const ui = UI[lang];
  const flow = useFlow();
  const P = PATHS_BY_LANG[lang];
  // A dónde volver al salir: el carrito de donde vino (normal o de reseller).
  // Sin ese estado (ej. entrada directa al link), se cae al listado de tours.
  const backTo = location.state?.backTo ?? P.horseback;

  const [booking, setBooking] = useState(null);
  const [loadingBooking, setLoadingBooking] = useState(true);
  const [bookingError, setBookingError] = useState("");
  const [customerId, setCustomerId] = useState(null);

  // UI
  const [useDeposit, setUseDeposit] = useState(false);
  const [showPaypalFeeInfo, setShowPaypalFeeInfo] = useState(false);
  const [showCancellationTerms, setShowCancellationTerms] = useState(false);
  const mode = useDeposit ? "deposit" : "full";

  // Form
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState({
    fullName: false,
    phone: false,
    email: false,
  });

  const toMoney = (v) => {
    const n = typeof v === "string" ? Number(v) : v;
    return Number.isFinite(n) ? n : 0;
  };

  const [showExitModal, setShowExitModal] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [pendingNav, setPendingNav] = useState(null);
  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [showTimeout, setShowTimeout] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [timedOut, setTimedOut] = useState(false);

  const shouldBlockExit = Boolean(
    bookingId &&
      !leaving &&
      !paymentCompleted &&
      (!booking || booking.status === "pending")
  );

  const openExitModal = (blocker = null) => {
    if (showExitModal) return;

    if (blocker) setPendingNav(blocker);
    setShowExitModal(true);
  };

  useConfirmExit(shouldBlockExit && !showExitModal, (blocker) => {
    openExitModal(blocker);
  });

  useEffect(() => {
    if (!bookingId) {
      navigate(P.home, { replace: true });
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        setLoadingBooking(true);
        setBookingError("");

        const res = await getBookingById(bookingId);

        const data = res?.data ?? res;

        if (!data?.ok || !data?.booking) {
          console.error("Respuesta inválida del servidor:", data);
          throw new Error("Respuesta inválida del servidor");
        }

        if (!cancelled) setBooking(data.booking);
      } catch (e) {
        console.error("Error loading booking:", e);
        const msg =
          lang === "es"
            ? ui.loadFailed
            : e?.response?.data?.message || e?.message || ui.loadFailed;

        if (!cancelled) setBookingError(msg);
      } finally {
        if (!cancelled) setLoadingBooking(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bookingId, navigate]); // eslint-disable-line react-hooks/exhaustive-deps

  const currency = "USD";

  const subtotal = useMemo(() => toMoney(booking?.subtotal), [booking]);
  const paypalFee = useMemo(() => toMoney(booking?.paypal_fee), [booking]);
  const total = useMemo(() => toMoney(booking?.total), [booking]);

  const depositAmount = useMemo(() => {
    if (!booking) return 0;
    return toMoney(booking.deposit_amount);
  }, [booking]);

  const fmt = (n) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(n);

  // Validators
  const nameOk = (v) =>
    /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*$/.test(v.trim()) &&
    v.trim().length >= 3;

  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

  // Optional; if given, it has to be a callable number for its country.
  const phoneOk = (v) => !v.trim() || isPhoneValid(v);

  const fullNameValid = nameOk(fullName);
  const emailValid = emailOk(email);
  const phoneValid = phoneOk(phone);
  const isFormValid = fullNameValid && emailValid && phoneValid;

  const showError = (field) => touched[field];

  const inputClass = (ok, show) =>
    [
      "mt-2 flex items-center gap-3 rounded-xl border bg-white px-4 py-3",
      "focus-within:ring-2 focus-within:ring-emerald-600/20",
      show && !ok ? "border-red-300 ring-1 ring-red-200" : "border-gray-200",
    ].join(" ");

  const descriptionText = useMemo(() => {
    if (!booking) return "";
    const date = booking.tour_date
      ? String(booking.tour_date).slice(0, 10)
      : "";
    const time = booking.start_time
      ? String(booking.start_time).slice(0, 5)
      : "";
    return `${booking.tour_name || "Tour"} – ${date} ${time}`;
  }, [booking]);

  // Para OrderSummaryBox: porcentaje real (inferido)
  const feePercentText = useMemo(() => {
    if (subtotal <= 0) return "";
    const pct = (paypalFee / subtotal) * 100;
    return `${pct.toFixed(1)}%`;
  }, [subtotal, paypalFee]);

  const holdDeadlineMs = useMemo(() => {
    if (!booking) return null;

    const expiresAt = Date.parse(booking.expires_at ?? "");
    if (Number.isFinite(expiresAt)) return expiresAt;

    const createdAt = Date.parse(booking.created_at ?? "");
    if (Number.isFinite(createdAt)) return createdAt + HOLD_WINDOW_MS;

    return null;
  }, [booking]);

  const handleBookingTimeout = useCallback(async () => {
    if (!bookingId || timedOut || paymentCompleted) return;

    setTimedOut(true);

    try {
      await expireBooking(bookingId);
    } catch (e) {
      console.error("expireBooking on timeout error:", e);
    } finally {
      setBooking((prev) =>
        prev
          ? {
              ...prev,
              status: "expired",
            }
          : prev
      );
      setShowTimeout(true);
    }
  }, [bookingId, timedOut, paymentCompleted]);

  useEffect(() => {
    if (!holdDeadlineMs || booking?.status !== "pending" || paymentCompleted) {
      setSecondsLeft(null);
      return;
    }

    const tick = () => {
      const next = Math.max(0, Math.floor((holdDeadlineMs - Date.now()) / 1000));
      setSecondsLeft(next);

      if (next === 0) {
        void handleBookingTimeout();
      }
    };

    tick();
    const intervalId = setInterval(tick, 1000);

    return () => clearInterval(intervalId);
  }, [holdDeadlineMs, booking?.status, paymentCompleted, handleBookingTimeout]);

  if (loadingBooking) {
    return (
      <main className="min-h-screen bg-white grid place-items-center px-6">
        <p className="text-gray-600">{ui.loading}</p>
      </main>
    );
  }

  if (bookingError) {
    return (
      <main className="min-h-screen bg-white grid place-items-center px-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{bookingError}</p>
        </div>
      </main>
    );
  }

  if (!booking) return null;

  return (
    <main className="min-h-screen bg-white">
      <header className="px-6 pt-10 pb-10">
        <div className="mx-auto max-w-6xl text-center">
          <h1 className="text-3xl font-bold text-gray-900">
            {ui.title}
          </h1>
          <p className="mt-2 flex items-center justify-center gap-2 text-sm text-gray-500">
            <FiLock className="h-4 w-4" />
            {ui.secure}
          </p>

        </div>
      </header>
      <TimeoutModal
        open={showTimeout}
        onClose={() => {
          setShowTimeout(false);
          navigate(P.horseback, { replace: true });
        }}
        onHelp={() => {
          setShowTimeout(false);
          navigate(P.contact);
        }}
      />

      <CancelBookingModal
        open={showExitModal}
        loading={leaving}
        onStay={() => {
          pendingNav?.reset?.();
          setPendingNav(null);
          setShowExitModal(false);
        }}
        onConfirm={async () => {
          try {
            setLeaving(true);
            await expireBooking(bookingId);
          } catch (e) {
            console.error("expireBooking error:", e);
          } finally {
            setLeaving(false);
            setShowExitModal(false);

            if (pendingNav?.proceed) {
              pendingNav.proceed();
              setPendingNav(null);
              return;
            }

            navigate(backTo, { replace: true });
          }
        }}
      />

      <section className="px-6 pb-12">
        <div className="mx-auto grid max-w-6xl gap-6 md:grid-cols-2">
          {/* LEFT */}

          <div className="relative rounded-2xl border border-gray-200 bg-white shadow-sm ">
            <div className="absolute -top-12 left-0 right-0 z-10 flex items-center gap-2">
              <button
                type="button"
                onClick={() => openExitModal(null)}
                aria-label={ui.exit}
                title={ui.exit}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white border border-red-200 text-red-600 hover:text-red-700 hover:border-red-300 shadow-sm transition focus:outline-none focus:ring-2 focus:ring-red-500/30"
              >
                <TbLogout2 className="h-5 w-5" />
              </button>

              {booking?.status === "pending" &&
                !paymentCompleted &&
                Number.isInteger(secondsLeft) && (
                  <HoldSpotCountdown secondsLeft={secondsLeft} />
                )}
            </div>

            <div className="px-8 pt-7 pb-5  ">
              <h2 className="text-xl font-semibold text-gray-900 ">
                {ui.contact}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {ui.contactSub}
              </p>
            </div>

            {saveError && <PaymentSaveError paypalId={saveError} ui={ui} />}

            <ContactForm
              fullName={fullName}
              setFullName={setFullName}
              phone={phone}
              setPhone={setPhone}
              email={email}
              setEmail={setEmail}
              touched={touched}
              setTouched={setTouched}
              fullNameValid={fullNameValid}
              phoneValid={phoneValid}
              emailValid={emailValid}
              inputClass={inputClass}
              showError={showError}
            />

            {/* Full payment */}
            <Collapse show={!useDeposit}>
              <PaymentPanel
                mode="full"
                mustBlockPay={!isFormValid}
                amount={total}
                description={descriptionText}
                bookingId={bookingId}
                blockedText={ui.blockedFull}
                customerPayload={{
                  name: fullName,
                  email,
                  phone: phone.trim() && touched.phone ? phone : "",
                }}
                onCustomerId={(id) => {
                  setCustomerId(id);
                }}
                onTimeout={handleBookingTimeout}
                onSuccess={async (summary) => {
                  try {
                    setPaymentCompleted(true);

                    const payload = {
                      bookingId,
                      customerId,
                      mode,
                      amount: summary.amount,
                      paypalOrderId: summary.paypalOrderId,
                      paypalCaptureId: summary.paypalCaptureId,
                      status: summary.status,
                    };

                    const res = await savePaymentWithRetry(payload);
                    if (!res?.ok || !res?.id)
                      throw new Error("Payment not saved");

                    navigate(flow("success", res.id), { replace: true });
                  } catch (e) {
                    // PayPal YA cobró: no se reactiva el botón (evita cobro doble).
                    // El webhook lo registra de respaldo; el cliente ve su ID.
                    console.error("Error saving payment:", e);
                    setSaveError(summary.paypalCaptureId || summary.paypalOrderId || "—");
                  }
                }}
              />

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 mt-1 mx-8 mb-8 md:mb-2">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 grid h-8 w-8 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                    <FiDollarSign className="h-4 w-4" />
                  </div>

                  <div className="flex-1">
                    <h3 className="text-base font-semibold text-emerald-900">
                      {ui.avoidFee}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-emerald-800">
                      {ui.avoidFeeText}
                    </p>
                  </div>
                </div>
              </div>
            </Collapse>

            {/* Deposit 20% */}
            <Collapse show={useDeposit}>
              <div className="px-8 pb-8 md:pb-2">
                <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
                  <div className="px-6 pt-6 pb-2">
                    <h3 className="text-lg font-semibold text-gray-900">
                      {ui.depositTitle}
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">
                      {ui.depositText(fmt(depositAmount))}
                    </p>
                  </div>

                  <div className="px-6 pt-6 pb-6">
                    <PaymentPanel
                      mode="deposit"
                      mustBlockPay={!isFormValid}
                      amount={depositAmount}
                      description={`${ui.depositDesc} – ${descriptionText}`}
                      bookingId={bookingId}
                      customerPayload={{
                        name: fullName,
                        email,
                        phone: phone.trim() && touched.phone ? phone : "",
                      }}
                      onCustomerId={(id) => {
                        setCustomerId(id);
                      }}
                      onTimeout={handleBookingTimeout}
                      onSuccess={async (summary) => {
                        try {
                          setPaymentCompleted(true);

                          const payload = {
                            bookingId,
                            customerId,
                            mode,
                            amount: summary.amount,
                            paypalOrderId: summary.paypalOrderId,
                            paypalCaptureId: summary.paypalCaptureId,
                            status: summary.status,
                          };

                          const res = await savePaymentWithRetry(payload);
                          if (!res?.ok || !res?.id)
                            throw new Error("Payment not saved");

                          navigate(flow("success", res.id), { replace: true });
                        } catch (e) {
                          // PayPal YA cobró: no se reactiva el botón (evita cobro doble).
                          // El webhook lo registra de respaldo; el cliente ve su ID.
                          console.error("Error saving payment:", e);
                          setSaveError(summary.paypalCaptureId || summary.paypalOrderId || "—");
                        }
                      }}
                      blockedText={ui.blockedDeposit}
                    />
                  </div>
                </div>
              </div>
            </Collapse>
          </div>

          {/* RIGHT */}
          <aside className="rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="px-8 pt-7 pb-5">
              <h2 className="text-xl font-semibold text-gray-900 ">
                {ui.summary}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {ui.summarySub}
              </p>
            </div>

            <div className="px-8 pb-8">
              <OrderSummaryBox
                subtotal={subtotal}
                paypalFee={paypalFee}
                total={total}
                fmt={fmt}
                feePercentText={feePercentText}
                showPaypalFeeInfo={showPaypalFeeInfo}
                setShowPaypalFeeInfo={setShowPaypalFeeInfo}
                // Link especial con monto fijo: sin desglose por persona.
                breakdown={booking.custom_subtotal != null ? null : {
                  adults: Number(booking.adults) || 0,
                  children: Number(booking.children) || 0,
                  babies: Number(booking.babies) || 0,
                  adultPrice: toMoney(booking.tour_price),
                  childPrice: toMoney(
                    booking.tour_child_price ?? booking.tour_price
                  ),
                }}
              />

              <DepositToggleCard
                useDeposit={useDeposit}
                setUseDeposit={setUseDeposit}
                depositAmount={depositAmount}
                fmt={fmt}
              />

              <p className="mt-6 text-center text-xs text-gray-400">
                {ui.agree}{" "}
                <button
                  type="button"
                  onClick={() => setShowCancellationTerms(true)}
                  className="font-medium text-gray-500 underline underline-offset-2 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 rounded"
                >
                  {ui.terms}
                </button>
              </p>

              <CancellationTermsModal
                open={showCancellationTerms}
                onClose={() => setShowCancellationTerms(false)}
              />
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

// Guarda el pago con reintentos (un fallo de red momentáneo no debe dejar al
// cliente sin confirmación).
async function savePaymentWithRetry(payload, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const res = await createPayment(payload);
      if (res?.ok && res?.id) return res;
      throw new Error(res?.message || "Payment not saved");
    } catch (e) {
      if (i >= tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

// PayPal cobró pero no se pudo confirmar aquí: el cliente NO debe pagar otra
// vez. El webhook de PayPal registra la reserva de respaldo.
function PaymentSaveError({ paypalId, ui }) {
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/50 p-5" role="alertdialog" aria-modal="true" aria-labelledby="pay-save-title">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
        <h2 id="pay-save-title" className="text-lg font-bold text-gray-900">{ui.savedTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          {ui.savedText}
        </p>
        <p className="mt-4 text-xs text-gray-500">PayPal ID</p>
        <p className="mt-1 break-all rounded-xl bg-gray-50 px-3 py-2 font-mono text-sm text-gray-900">{paypalId}</p>
        <a
          href={`https://wa.me/50661824352?text=${encodeURIComponent(ui.savedWa(paypalId))}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex min-h-12 items-center justify-center rounded-full bg-[#25D366] px-5 text-sm font-bold text-white"
        >
          {ui.whatsapp}
        </a>
      </div>
    </div>
  );
}
