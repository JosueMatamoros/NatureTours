import React from "react";
import CancellationTermsModal from "../ui/CancellationTermsModal";
import WhatsAppButton from "../ui/WhatsAppButton";
import { FaWhatsapp } from "react-icons/fa";
import {
  FiPhone,
  FiChevronDown,
  FiPlusCircle,
  FiBookmark,
  FiShield,
  FiHeart,
} from "react-icons/fi";

export default function ContactInfoPanel({
  phoneDisplay = "+506 8182 4352",
  phoneE164 = "50681824352",
  whatsappE164 = "50661824352", // WhatsApp de la empresa (distinto al de llamadas)
  whatsappMessage = "Hello, I would like more information about the tour.",
  servicesHref = "/services",
  policiesHref = "/policies", // optional, in case you use it later
}) {
  const whatsappUrl = `https://wa.me/${whatsappE164}?text=${encodeURIComponent(
    whatsappMessage
  )}`;

  const [showCancellation, setShowCancellation] = React.useState(false);

  // Mobile-only toggle for the white info card
  const [showImportantMobile, setShowImportantMobile] = React.useState(false);

  return (
    <aside className="h-full space-y-4">
      <WhatsAppButton phone={whatsappE164} message={whatsappMessage} />

      {/* Línea directa: tarjeta verde oscura */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-900 to-[#0b2a1d] p-6 text-white shadow-[0_18px_40px_-20px_rgba(6,78,59,0.8)] sm:p-7">
        <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-emerald-400/10 blur-2xl" />
        <span className="pointer-events-none absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-amber-300/10 blur-2xl" />

        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-emerald-100 ring-1 ring-white/15">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
            Direct line
          </span>

          <h3 className="mt-3 text-2xl font-extrabold tracking-tight">
            Couldn&apos;t find availability?
          </h3>
          <p className="mt-1 text-sm text-emerald-100/80">
            Call or message us and we&apos;ll help you open up spots.
          </p>

          <a
            href={`tel:+${phoneE164}`}
            className="mt-4 flex items-center gap-3 text-3xl font-extrabold tracking-tight transition hover:text-amber-200"
          >
            <FiPhone className="h-6 w-6 text-amber-300" />
            {phoneDisplay}
          </a>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-emerald-950 shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:brightness-105"
            >
              <FaWhatsapp className="h-5 w-5" />
              WhatsApp
            </a>
            <a
              href={`tel:+${phoneE164}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm font-bold text-white ring-1 ring-white/25 transition hover:-translate-y-0.5 hover:bg-white/15"
            >
              <FiPhone className="h-4 w-4" />
              Call
            </a>
          </div>
        </div>
      </div>

      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setShowImportantMobile((v) => !v)}
          className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-3.5 text-sm font-semibold text-gray-900 ring-1 ring-gray-200 hover:bg-gray-50"
        >
          {showImportantMobile ? "Hide information" : "Important information"}
          <FiChevronDown className={`h-4 w-4 transition-transform ${showImportantMobile ? "rotate-180" : ""}`} />
        </button>
      </div>

      <div className={`${showImportantMobile ? "block" : "hidden"} lg:block`}>
        <div className="rounded-3xl bg-white p-6 shadow-[0_10px_30px_rgba(6,78,59,0.08)] ring-1 ring-black/5 sm:p-7">
          <h4 className="hidden text-lg font-extrabold text-gray-900 lg:block">
            Important information
          </h4>

          <ul className="divide-y divide-gray-100 lg:mt-3">
            <InfoRow icon={FiPlusCircle} title="Additional services">
              If you need any extra service, mention it in the comment.{" "}
              <a href={servicesHref} className="font-semibold text-emerald-700 hover:underline">
                View all services
              </a>
            </InfoRow>

            <InfoRow icon={FiBookmark} title="Already have a booking?">
              Mention the booking number or details so we can help you faster.
            </InfoRow>

            <InfoRow icon={FiShield} title="Cancellation policies">
              In case of no-show, <b className="text-gray-800">no refund will be issued</b>.{" "}
              <b className="text-gray-800">No cancellations</b> due to weather conditions.{" "}
              <button
                type="button"
                onClick={() => setShowCancellation(true)}
                className="font-semibold text-emerald-700 hover:underline"
              >
                View policies
              </button>
            </InfoRow>
          </ul>

          <div className="mt-4 flex gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-100">
            <FiHeart className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h4 className="text-sm font-extrabold text-amber-900">
                Final prices · taxes included
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/80">
                No hidden fees. We&apos;re a local family, not a commercial
                company, and we offer fair and honest treatment to every visitor.
              </p>
            </div>
          </div>
        </div>
      </div>

      <CancellationTermsModal
        open={showCancellation}
        onClose={() => setShowCancellation(false)}
      />
    </aside>
  );
}

function InfoRow({ icon: Icon, title, children }) {
  return (
    <li className="flex gap-3.5 py-4 first:pt-2 last:pb-1">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="text-sm leading-relaxed text-gray-600">
        <p className="font-semibold text-gray-900">{title}</p>
        <p className="mt-0.5">{children}</p>
      </div>
    </li>
  );
}
