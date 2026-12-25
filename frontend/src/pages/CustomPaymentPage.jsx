// src/pages/CustomPaymentPage.jsx
// Pago personalizado: /custom-payment (no enlazado en el sitio, solo desde
// el panel de links). El cliente pone monto y descripción, confirma y paga
// con PayPal. Se registra sin reserva y llega un correo propio (no de tour).
// Acepta ?amount=…&description=… para mandar el link ya prellenado.
//
// Variantes (kind):
//   custom   /custom-payment          monto exacto (PayPal descuenta su fee a la empresa)
//            /custom-payment?fee=1    = /pay-balance
//   tip      /tip                     propina, sin fee, título EN/ES
//   balance  /pay-balance             saldo restante de un tour (el cliente pone el monto), + fee PayPal
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import {
  FiLock,
  FiDollarSign,
  FiFileText,
  FiUser,
  FiMail,
  FiPhone,
  FiEdit2,
  FiCheckCircle,
  FiAlertTriangle,
} from "react-icons/fi";
import WhatsAppButton from "../components/ui/WhatsAppButton";
import { createCustomPayment } from "../../services/custom-payments.api";
import LanguageToggle from "../components/home/LanguageToggle";
import { useDocumentLang, useLang } from "../i18n/lang";

const PAYPAL_CLIENT_ID = import.meta.env.VITE_PAYPAL_CLIENT_ID;
const FEE_RATE = 0.054;
const round2 = (n) => Math.round(n * 100) / 100;

const KINDS_EN = {
  custom: {
    title: "Secure Payment",
    subtitle: null,
    descLabel: "Description",
    descPlaceholder: "e.g. Balance for private horseback tour on Nov 4",
    descRequired: true,
    presets: null,
  },
  tip: {
    title: "Tip for our team",
    subtitle: null,
    intro: "Thank you for riding with us!",
    descLabel: "Message",
    descPlaceholder: "Write your message here",
    descRequired: false,
    defaultDescription: "Tip",
    presets: [5, 10, 20, 30],
    paypalPrefix: "Nature Tours – Tip",
  },
  // /service?description=…&amount=…[&fee=1]: link de servicio (transporte,
  // extras) generado en el admin. Monto y descripción fijos; solo pide datos.
  service: {
    title: "Secure Payment",
    subtitle: null,
    descLabel: "Service",
    descRequired: true,
    presets: null,
    locked: true,
  },
  balance: {
    title: "Pay your tour balance",
    subtitle: null,
    intro: "Pay the remaining balance of your booking online.",
    descLabel: "Booking name & date",
    descPlaceholder: "e.g. John Smith, Nov 24",
    descRequired: true,
    presets: null,
    fee: true,
  },
};

// Versión en español (/es/pago-personalizado, /es/propina, /es/servicio,
// /es/pagar-saldo). Mismas reglas; solo cambian los textos.
const KINDS_ES = {
  custom: { ...KINDS_EN.custom, title: "Pago seguro", descLabel: "Descripción", descPlaceholder: "Ej.: saldo de la cabalgata privada del 4 de noviembre" },
  tip: {
    ...KINDS_EN.tip,
    title: "Propina para nuestro equipo",
    intro: "¡Gracias por cabalgar con nosotros!",
    descLabel: "Mensaje",
    descPlaceholder: "Escribe tu mensaje aquí",
    defaultDescription: "Propina",
  },
  service: { ...KINDS_EN.service, title: "Pago seguro", descLabel: "Servicio" },
  balance: {
    ...KINDS_EN.balance,
    title: "Paga el saldo de tu tour",
    intro: "Paga en línea el saldo restante de tu reserva.",
    descLabel: "Nombre y fecha de la reserva",
    descPlaceholder: "Ej.: Juan Pérez, 24 de noviembre",
  },
};

const UI = {
  en: {
    steps: ["Details", "Confirm", "Done"],
    errAmount: "Enter an amount of at least $1.00", errMax: (m) => `Maximum ${m} per payment`,
    errDesc: "Tell us what this payment is for", errName: "Enter your full name", errEmail: "Enter a valid email", errPhone: "Enter a valid phone number",
    secure: "Processed securely by PayPal", amount: "Amount", fee: "PayPal fee (5.4%)", incomplete: "This payment link is incomplete. Please contact us.",
    amountUsd: "Amount (USD)", yourDetails: "Your details, to send you the payment confirmation.",
    name: "Full name", namePh: "Your full name", email: "Email", emailPh: "you@example.com", phone: "Phone (optional)", phonePh: "+1 (415) 555-2671", phoneShort: "Phone", nameShort: "Name",
    review: "Review payment", paying: "You are paying", plusFee: (a, f) => `USD · ${a} + ${f} PayPal fee`, desc: "Description", edit: "Edit details",
    config: "Payment configuration error",
    savedButNot: (id) => `Your payment went through but we couldn't confirm it automatically. Please contact us with this PayPal ID: ${id}`,
    failed: "The payment could not be completed. Please try again.", confirming: "Confirming your payment…",
    received: "Payment received", thanks: (n) => `Thank you, ${n}! A confirmation was sent to`, paid: "Amount paid", paymentId: "Payment ID",
    wa: "Hello, I have a question about a payment.",
  },
  es: {
    steps: ["Datos", "Confirmar", "Listo"],
    errAmount: "Escribe un monto de al menos $1.00", errMax: (m) => `Máximo ${m} por pago`,
    errDesc: "Cuéntanos para qué es este pago", errName: "Escribe tu nombre completo", errEmail: "Escribe un correo válido", errPhone: "Escribe un teléfono válido",
    secure: "Procesado de forma segura por PayPal", amount: "Monto", fee: "Comisión de PayPal (5.4%)", incomplete: "Este link de pago está incompleto. Escríbenos, por favor.",
    amountUsd: "Monto (USD)", yourDetails: "Tus datos, para enviarte la confirmación del pago.",
    name: "Nombre completo", namePh: "Tu nombre completo", email: "Correo", emailPh: "tu@correo.com", phone: "Teléfono (opcional)", phonePh: "+506 8888 8888", phoneShort: "Teléfono", nameShort: "Nombre",
    review: "Revisar el pago", paying: "Vas a pagar", plusFee: (a, f) => `USD · ${a} + ${f} de comisión de PayPal`, desc: "Descripción", edit: "Editar datos",
    config: "Error en la configuración del pago",
    savedButNot: (id) => `Tu pago se realizó, pero no pudimos confirmarlo automáticamente. Escríbenos con este ID de PayPal: ${id}`,
    failed: "No se pudo completar el pago. Inténtalo de nuevo.", confirming: "Confirmando tu pago…",
    received: "Pago recibido", thanks: (n) => `¡Gracias, ${n}! Te enviamos la confirmación a`, paid: "Monto pagado", paymentId: "ID del pago",
    wa: "Hola, tengo una pregunta sobre un pago.",
  },
};

const MAX_AMOUNT = 10000;

const fmt = (n) =>
  `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const NAME_RE = /^[\p{L}\s'.-]{3,}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s-]{8,20}$/;

function StepDots({ step }) {
  const steps = UI[useLang()].steps;
  return (
    <ol className="mb-6 flex items-center justify-center gap-2 text-xs font-semibold">
      {steps.map((label, i) => {
        const active = i === step;
        const done = i < step;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={[
                "grid h-6 w-6 place-items-center rounded-full",
                done
                  ? "bg-emerald-600 text-white"
                  : active
                  ? "bg-emerald-100 text-emerald-700 ring-2 ring-emerald-600"
                  : "bg-gray-100 text-gray-400",
              ].join(" ")}
            >
              {done ? "✓" : i + 1}
            </span>
            <span className={active || done ? "text-gray-800" : "text-gray-400"}>{label}</span>
            {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-gray-200" />}
          </li>
        );
      })}
    </ol>
  );
}

function Field({ icon, label, required, error, children }) {
  const Ico = { C: icon };
  return (
    <label className="block">
      <span className="text-sm font-semibold text-gray-800">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      <div
        className={[
          "mt-2 flex items-start gap-3 rounded-xl border bg-white px-4 py-3 transition focus-within:ring-2",
          error
            ? "border-red-300 focus-within:ring-red-500/20"
            : "border-gray-200 focus-within:border-emerald-500 focus-within:ring-emerald-500/20",
        ].join(" ")}
      >
        <Ico.C className="mt-0.5 h-5 w-5 shrink-0 text-gray-400" />
        {children}
      </div>
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </label>
  );
}

export default function CustomPaymentPage({ kind = "custom" }) {
  const [params] = useSearchParams();
  const lang = useDocumentLang();
  const ui = UI[lang];
  const KINDS = lang === "es" ? KINDS_ES : KINDS_EN;
  const money = fmt;
  // /custom-payment?fee=1 es lo mismo que /pay-balance (saldo, el cliente pone el monto).
  const effKind = kind === "custom" && params.get("fee") === "1" ? "balance" : kind;
  const cfg = KINDS[effKind] ?? KINDS.custom;
  const locked = Boolean(cfg.locked);
  // En un link de servicio la comisión la decide el admin al crearlo (?fee=1).
  const withFee = locked ? params.get("fee") === "1" : Boolean(cfg.fee);
  const kindKey = locked ? (withFee ? "custom_fee" : "custom") : effKind;
  // Link de saldo de una reserva (?b=<id>): ya tenemos sus datos, se va directo a pagar.
  const bookingRef = locked && /^[0-9a-f-]{36}$/i.test(params.get("b") || "") ? params.get("b") : null;

  // Propina: no se piden datos (nombre y correo salen de PayPal al pagar).
  const noDetails = Boolean(bookingRef) || effKind === "tip";
  const [step, setStep] = useState(bookingRef ? 1 : 0);
  const [amount, setAmount] = useState(() => params.get("amount") ?? "");
  const [description, setDescription] = useState(() => params.get("description") ?? "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [payError, setPayError] = useState("");
  const [result, setResult] = useState(null); // { id, paypalCaptureId }

  // Página no pública: que no la indexen.
  useEffect(() => {
    document.title = `${cfg.title} | Nature Tours La Fortuna`;
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [cfg.title]);

  const amountNum = round2(Number(amount) || 0);
  const feeNum = withFee ? round2(amountNum * FEE_RATE) : 0;
  const totalNum = round2(amountNum + feeNum);
  // El backend pide mínimo 3 caracteres: un mensaje corto se antepone al default.
  const descTrim = description.trim();
  const finalDescription = !cfg.defaultDescription || descTrim.length >= 3
    ? descTrim
    : descTrim ? `${cfg.defaultDescription}: ${descTrim}` : cfg.defaultDescription;

  const errors = useMemo(() => {
    const e = {};
    if (!(amountNum >= 1)) e.amount = ui.errAmount;
    else if (amountNum > MAX_AMOUNT) e.amount = ui.errMax(money(MAX_AMOUNT));
    if (cfg.descRequired && description.trim().length < 3) e.description = ui.errDesc;
    if (!noDetails && !NAME_RE.test(name.trim())) e.name = ui.errName;
    if (!noDetails && !EMAIL_RE.test(email.trim())) e.email = ui.errEmail;
    if (phone.trim() && !PHONE_RE.test(phone.trim())) e.phone = ui.errPhone;
    return e;
  }, [amountNum, description, name, email, phone, ui]); // eslint-disable-line react-hooks/exhaustive-deps

  const isValid = Object.keys(errors).length === 0;
  const err = (k) => (touched ? errors[k] : undefined);

  function goReview(e) {
    e.preventDefault();
    setTouched(true);
    if (!isValid) return;
    setPayError("");
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const paypalDescription = (
    cfg.paypalPrefix ? `${cfg.paypalPrefix}: ${finalDescription}` : `Nature Tours – ${finalDescription}`
  ).slice(0, 127);

  return (
    <main className="min-h-screen bg-linear-to-b from-emerald-50 via-white to-white">
      <header className="px-6 pt-4 pb-6 text-center">
        <div className="flex h-9 justify-end">{step === 0 && <LanguageToggle />}</div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.25em] text-emerald-600">
          Nature Tours La Fortuna
        </p>
        <h1 className="mt-2 text-3xl font-bold text-gray-900">{cfg.title}</h1>
        {cfg.subtitle && <p className="mt-1 text-lg font-semibold text-gray-500">{cfg.subtitle}</p>}
        {cfg.intro && <p className="mx-auto mt-3 max-w-md text-sm text-gray-600">{cfg.intro}</p>}
        <p className="mt-2 flex items-center justify-center gap-2 text-sm text-gray-500">
          <FiLock className="h-4 w-4" />
          {ui.secure}
        </p>
      </header>

      <section className="px-4 pb-16">
        <div className="mx-auto max-w-lg">
          {!bookingRef && <StepDots step={step} />}

          {/* Paso 1: datos */}
          {step === 0 && (
            <form
              onSubmit={goReview}
              noValidate
              className="space-y-5 rounded-3xl border border-gray-200 bg-white p-6 shadow-[0_20px_50px_rgba(15,23,42,0.06)] sm:p-8"
            >
              {locked ? (
                <div className="rounded-2xl bg-emerald-50/60 p-5 ring-1 ring-emerald-200">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{cfg.descLabel}</p>
                  <p className="mt-1 text-lg font-bold text-gray-900">{description || "—"}</p>
                  <div className="mt-4 space-y-1 border-t border-emerald-200 pt-3 text-sm">
                    {withFee && (
                      <>
                        <div className="flex justify-between text-gray-600"><span>{ui.amount}</span><span>{money(amountNum)}</span></div>
                        <div className="flex justify-between text-gray-600"><span>{ui.fee}</span><span>{money(feeNum)}</span></div>
                      </>
                    )}
                    <div className="flex items-baseline justify-between font-bold text-gray-900">
                      <span>Total</span><span className="text-2xl">{money(totalNum)}</span>
                    </div>
                  </div>
                  {(errors.amount || errors.description) && (
                    <p className="mt-2 text-xs text-red-600">{ui.incomplete}</p>
                  )}
                </div>
              ) : (
              <>
              <div>
                <span className="text-sm font-semibold text-gray-800">
                  {ui.amountUsd} <span className="text-red-500">*</span>
                </span>
                <div
                  className={[
                    "mt-2 flex items-center gap-2 rounded-2xl border-2 bg-emerald-50/40 px-5 py-4 transition focus-within:bg-white",
                    err("amount") ? "border-red-300" : "border-emerald-200 focus-within:border-emerald-500",
                  ].join(" ")}
                >
                  <span className="text-3xl font-bold text-emerald-600">$</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-transparent text-3xl font-bold text-gray-900 outline-none placeholder:text-gray-300 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <span className="text-sm font-semibold text-gray-400">USD</span>
                </div>
                {err("amount") && <p className="mt-1.5 text-xs text-red-600">{err("amount")}</p>}
                {cfg.presets && (
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {cfg.presets.map((p) => (
                      <button key={p} type="button" onClick={() => setAmount(String(p))}
                        className={[
                          "rounded-xl py-2.5 text-sm font-bold ring-1 transition",
                          amountNum === p ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-gray-700 ring-gray-200 hover:bg-emerald-50",
                        ].join(" ")}>
                        ${p}
                      </button>
                    ))}
                  </div>
                )}
                {withFee && amountNum > 0 && (
                  <div className="mt-3 space-y-1 rounded-xl bg-gray-50 px-4 py-3 text-sm">
                    <div className="flex justify-between text-gray-600"><span>{ui.amount}</span><span>{money(amountNum)}</span></div>
                    <div className="flex justify-between text-gray-600"><span>{ui.fee}</span><span>{money(feeNum)}</span></div>
                    <div className="flex justify-between border-t border-gray-200 pt-1 font-bold text-gray-900"><span>Total</span><span>{money(totalNum)}</span></div>
                  </div>
                )}
              </div>

              <Field icon={FiFileText} label={cfg.descLabel} required={cfg.descRequired} error={err("description")}>
                <textarea
                  rows={3}
                  maxLength={500}
                  placeholder={cfg.descPlaceholder}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full resize-none bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400"
                />
              </Field>
              </>
              )}

              {!noDetails && <div className="border-t border-gray-100 pt-5">
                <p className="mb-4 text-sm text-gray-500">
                  {ui.yourDetails}
                </p>
                <div className="space-y-4">
                  <Field icon={FiUser} label={ui.name} required error={err("name")}>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={ui.namePh}
                      autoComplete="name"
                      className="w-full bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400"
                    />
                  </Field>
                  <Field icon={FiMail} label={ui.email} required error={err("email")}>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={ui.emailPh}
                      autoComplete="email"
                      className="w-full bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400"
                    />
                  </Field>
                  <Field icon={FiPhone} label={ui.phone} error={err("phone")}>
                    <input
                      value={phone}
                      onChange={(e) => {
                        if (/^[0-9+\s-]*$/.test(e.target.value)) setPhone(e.target.value);
                      }}
                      placeholder={ui.phonePh}
                      autoComplete="tel"
                      inputMode="tel"
                      className="w-full bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400"
                    />
                  </Field>
                </div>
              </div>}

              <button
                type="submit"
                className="w-full rounded-2xl bg-emerald-600 py-4 text-base font-semibold text-white shadow-[0_10px_25px_rgba(5,150,105,0.25)] transition hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/30"
              >
                {ui.review}
              </button>
            </form>
          )}

          {/* Paso 2: confirmación + PayPal */}
          {step === 1 && (
            <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-[0_20px_50px_rgba(15,23,42,0.06)]">
              <div className="bg-linear-to-br from-emerald-500 to-emerald-700 px-6 py-8 text-center text-white sm:px-8">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-50/80">
                  {ui.paying}
                </p>
                <p className="mt-2 text-5xl font-black tracking-tight">{money(totalNum)}</p>
                <p className="mt-1 text-sm text-emerald-50/90">
                  {withFee ? ui.plusFee(money(amountNum), money(feeNum)) : "USD"}
                </p>
              </div>

              <div className="space-y-5 p-6 sm:p-8">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {ui.desc}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap rounded-2xl border border-emerald-100 bg-emerald-50/50 px-4 py-3 text-sm leading-relaxed text-gray-800">
                    {finalDescription}
                  </p>
                </div>

                {!noDetails && <dl className="grid gap-3 rounded-2xl bg-gray-50 px-4 py-4 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-500">{ui.nameShort}</dt>
                    <dd className="text-right font-medium text-gray-900">{name.trim()}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-500">{ui.email}</dt>
                    <dd className="break-all text-right font-medium text-gray-900">{email.trim()}</dd>
                  </div>
                  {phone.trim() && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-500">{ui.phoneShort}</dt>
                      <dd className="text-right font-medium text-gray-900">{phone.trim()}</dd>
                    </div>
                  )}
                </dl>}

                {!processing && !bookingRef && (
                  <button
                    type="button"
                    onClick={() => setStep(0)}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 underline-offset-2 hover:underline"
                  >
                    <FiEdit2 className="h-4 w-4" /> {ui.edit}
                  </button>
                )}

                <div className="border-t border-gray-100 pt-5">
                  {!PAYPAL_CLIENT_ID ? (
                    <p className="text-sm text-red-600">{ui.config}</p>
                  ) : (
                    <PayPalScriptProvider
                      options={{ clientId: PAYPAL_CLIENT_ID, currency: "USD", intent: "capture", ...(lang === "es" && { locale: "es_XC" }) }}
                    >
                      <PayPalButtons
                        style={{ layout: "vertical" }}
                        disabled={processing}
                        forceReRender={[totalNum, paypalDescription]}
                        createOrder={(_data, actions) =>
                          actions.order.create({
                            purchase_units: [
                              {
                                description: paypalDescription,
                                custom_id: `ntc|${kindKey}`,
                                amount: { currency_code: "USD", value: totalNum.toFixed(2) },
                              },
                            ],
                          })
                        }
                        onApprove={async (_data, actions) => {
                          setProcessing(true);
                          setPayError("");
                          let capture = null;
                          let details = null;
                          try {
                            details = await actions.order.capture();
                            capture = details?.purchase_units?.[0]?.payments?.captures?.[0] ?? null;
                            const res = await createCustomPayment({
                              ...(bookingRef
                                ? { bookingId: bookingRef }
                                : noDetails
                                  // Propina: nombre y correo del que pagó en PayPal.
                                  ? { name: [details?.payer?.name?.given_name, details?.payer?.name?.surname].filter(Boolean).join(" ") || "Guest", email: details?.payer?.email_address || "" }
                                  : { name: name.trim(), email: email.trim(), phone: phone.trim() }),
                              description: finalDescription,
                              amount: capture?.amount?.value ? Number(capture.amount.value) : totalNum,
                              kind: kindKey,
                              fee: feeNum,
                              paypalOrderId: details?.id,
                              paypalCaptureId: capture?.id ?? null,
                              status: String(capture?.status ?? details?.status ?? "").toLowerCase(),
                            });
                            if (!res?.ok || !res?.id) throw new Error("Payment not saved");
                            setResult({ id: res.id, paypalCaptureId: capture?.id ?? null });
                            setStep(2);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          } catch (e) {
                            console.error("Custom payment error:", e);
                            setPayError(
                              details?.id
                                ? ui.savedButNot(capture?.id ?? details.id)
                                : ui.failed
                            );
                          } finally {
                            setProcessing(false);
                          }
                        }}
                        onError={(e) => {
                          console.error("PayPal error:", e);
                          setPayError(ui.failed);
                        }}
                      />
                    </PayPalScriptProvider>
                  )}

                  {processing && (
                    <p className="mt-3 text-center text-sm font-semibold text-gray-600">
                      {ui.confirming}
                    </p>
                  )}
                  {payError && (
                    <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                      <FiAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      {payError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Paso 3: listo */}
          {step === 2 && result && (
            <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-[0_20px_50px_rgba(15,23,42,0.06)]">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600">
                <FiCheckCircle className="h-9 w-9" />
              </span>
              <h2 className="mt-4 text-2xl font-bold text-gray-900">{ui.received}</h2>
              <p className="mt-1 text-sm text-gray-500">
                {ui.thanks(name.trim().split(" ")[0])}{" "}
                <span className="font-semibold text-gray-700">{email.trim()}</span>.
              </p>

              <div className="mt-6 space-y-3 rounded-2xl bg-gray-50 px-5 py-5 text-left text-sm">
                <div className="flex justify-between">
                  <span className="flex items-center gap-2 text-gray-500">
                    <FiDollarSign /> {ui.paid}
                  </span>
                  <span className="text-lg font-bold text-emerald-600">{money(totalNum)}</span>
                </div>
                <div>
                  <span className="text-gray-500">{ui.desc}</span>
                  <p className="mt-1 whitespace-pre-wrap text-gray-800">{finalDescription}</p>
                </div>
                <div className="flex justify-between gap-4 border-t border-gray-200 pt-3 text-xs">
                  <span className="text-gray-500">{ui.paymentId}</span>
                  <span className="break-all font-mono text-gray-700">{result.id}</span>
                </div>
                {result.paypalCaptureId && (
                  <div className="flex justify-between gap-4 text-xs">
                    <span className="text-gray-500">PayPal ID</span>
                    <span className="font-mono text-gray-700">{result.paypalCaptureId}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <WhatsAppButton message={ui.wa} />
    </main>
  );
}
