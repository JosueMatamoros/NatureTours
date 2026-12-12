import { FiInfo } from "react-icons/fi";
import { useLang } from "../../i18n/lang";

const UI = {
  en: {
    adults: "Adults", children: "Children", babies: "Babies", free: "Free", taxes: "* Taxes are included in the subtotal",
    fee: "PayPal processing fee", feeAria: "PayPal processing fee information",
    tip: (p) => <>This fee equals <span className="font-semibold">{p}</span> of the subtotal and is calculated automatically.</>,
    info: (p) => <>The <span className="font-semibold">PayPal processing fee</span> reflects<span className="font-semibold"> {p}</span>, which covers PayPal transaction costs applicable in Costa Rica.</>,
    total: "Total with PayPal",
  },
  es: {
    adults: "Adultos", children: "Niños", babies: "Bebés", free: "Gratis", taxes: "* Los impuestos están incluidos en el subtotal",
    fee: "Comisión de PayPal", feeAria: "Información sobre la comisión de PayPal",
    tip: (p) => <>Esta comisión equivale al <span className="font-semibold">{p}</span> del subtotal y se calcula automáticamente.</>,
    info: (p) => <>La <span className="font-semibold">comisión de PayPal</span> es del<span className="font-semibold"> {p}</span> y cubre los costos de transacción de PayPal que aplican en Costa Rica.</>,
    total: "Total con PayPal",
  },
};

export default function OrderSummaryBox({
  subtotal,
  paypalFee,
  total,
  fmt,
  feePercentText,
  showPaypalFeeInfo,
  setShowPaypalFeeInfo,
  breakdown = null, // { adults, children, babies, adultPrice, childPrice }
}) {
  const ui = UI[useLang()];
  const hasBreakdown = Boolean(breakdown && breakdown.adults > 0);

  return (
    <div className="rounded-2xl bg-gray-50 px-6 py-5">
      {hasBreakdown && (
        <div className="mb-3 space-y-2 border-b border-gray-200 pb-3">
          <div className="flex items-center justify-between text-sm text-gray-600">
            <span>
              {ui.adults} ({breakdown.adults} × {fmt(breakdown.adultPrice)})
            </span>
            <span className="font-medium text-gray-900">
              {fmt(breakdown.adults * breakdown.adultPrice)}
            </span>
          </div>

          {breakdown.children > 0 && (
            <div className="flex items-center justify-between text-sm text-gray-600">
              <span>
                {ui.children} ({breakdown.children} × {fmt(breakdown.childPrice)})
              </span>
              <span className="font-medium text-gray-900">
                {fmt(breakdown.children * breakdown.childPrice)}
              </span>
            </div>
          )}

          {breakdown.babies > 0 && (
            <div className="flex items-center justify-between text-sm text-gray-600">
              <span>{ui.babies} ({breakdown.babies})</span>
              <span className="font-medium text-emerald-600">{ui.free}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-gray-600">
        <span>Subtotal</span>
        <span className="font-semibold text-gray-900">{fmt(subtotal)}</span>
      </div>

      <p className="mt-2 text-xs text-gray-400">
        {ui.taxes}
      </p>

      <div className="mt-4 border-t border-gray-200 pt-4">
        <div className="flex items-center justify-between text-sm text-gray-600">
          <span className="flex items-center gap-2">
            {ui.fee}
            <span className="relative inline-flex">
              <button
                type="button"
                onClick={() => setShowPaypalFeeInfo((s) => !s)}
                className="group inline-flex items-center justify-center rounded-full p-1 text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                aria-label={ui.feeAria}
                aria-expanded={showPaypalFeeInfo}
              >
                <FiInfo className="h-4 w-4" />
              </button>

              <div className="pointer-events-none absolute left-1/2 top-full z-10 mt-2 w-64 -translate-x-1/2 opacity-0 transition-opacity group-hover:opacity-100">
                <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 shadow-lg">
                  {ui.tip(feePercentText)}
                </div>
              </div>
            </span>
          </span>

          <span className="font-semibold text-orange-500">
            +{fmt(paypalFee)}
          </span>
        </div>

        {showPaypalFeeInfo ? (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {ui.info(feePercentText)}
          </div>
        ) : null}
      </div>

      <div className="mt-4 border-t border-gray-200 pt-4">
        <div className="flex items-center justify-between text-base font-semibold">
          <span className="text-gray-900">{ui.total}</span>
          <span className="text-gray-900">{fmt(total)}</span>
        </div>
      </div>
    </div>
  );
}
