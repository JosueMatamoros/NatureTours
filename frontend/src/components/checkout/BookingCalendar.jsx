// Calendario de reservas del cliente (público). Grilla mensual compacta:
// días disponibles en verde, hoy en ámbar, agotados con "Sold out".
// Mientras carga la disponibilidad del mes no se puede elegir ningún día
// (así nadie elige un día que un segundo después aparece agotado).
// El CalendarPicker (react-day-picker) se queda para las pantallas del admin.
import { useMemo, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { useLang, localeOf } from "../../i18n/lang";

const UI = {
  en: { weekdays: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], prev: "Previous month", next: "Next month", soldOut: "Sold out", soldOutAria: (d) => `${d}, sold out`, today: "Today" },
  es: { weekdays: ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"], prev: "Mes anterior", next: "Mes siguiente", soldOut: "Agotado", soldOutAria: (d) => `${d}, agotado`, today: "Hoy" },
};
const pad = (n) => String(n).padStart(2, "0");
const ymdOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

export default function BookingCalendar({
  selected, // "YYYY-MM-DD"
  onSelect,
  onMonthChange, // recibe un Date (mediodía del día 1)
  fullDaysSet, // Set("YYYY-MM-DD") agotados o cerrados
  loading = false, // disponibilidad del mes cargando
}) {
  const lang = useLang();
  const ui = UI[lang];
  const today = new Date();
  const todayYmd = ymdOf(today.getFullYear(), today.getMonth(), today.getDate());
  const [view, setView] = useState(() => {
    const base = selected ? new Date(`${selected}T12:00:00`) : today;
    return { y: base.getFullYear(), m: base.getMonth() };
  });

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const offset = (first.getDay() + 6) % 7; // lunes primero
    const days = new Date(view.y, view.m + 1, 0).getDate();
    return [
      ...Array(offset).fill(null),
      ...Array.from({ length: days }, (_, i) => i + 1),
    ];
  }, [view]);

  const atCurrentMonth =
    view.y === today.getFullYear() && view.m === today.getMonth();

  const go = (delta) => {
    const d = new Date(view.y, view.m + delta, 1, 12);
    setView({ y: d.getFullYear(), m: d.getMonth() });
    onMonthChange?.(d);
  };

  const monthLabel = new Date(view.y, view.m, 1).toLocaleDateString(localeOf(lang), {
    month: "long",
    year: "numeric",
  });

  const navBtn =
    "grid h-8 w-8 place-items-center rounded-full text-gray-500 transition hover:bg-emerald-50 hover:text-emerald-700 active:scale-90 disabled:pointer-events-none disabled:opacity-25";

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => go(-1)} disabled={atCurrentMonth} aria-label={ui.prev} className={navBtn}>
          <FiChevronLeft className="h-5 w-5" />
        </button>
        <p key={monthLabel} className="nt-fade-in text-sm font-semibold text-gray-900">
          {monthLabel}
        </p>
        <button type="button" onClick={() => go(1)} aria-label={ui.next} className={navBtn}>
          <FiChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div key={`${view.y}-${view.m}`} className="nt-fade-in grid grid-cols-7 gap-1 text-center">
        {ui.weekdays.map((w) => (
          <span key={w} className="pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
            {w}
          </span>
        ))}

        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const ymd = ymdOf(view.y, view.m, d);
          const past = ymd < todayYmd;
          const soldOut = !past && fullDaysSet?.has(ymd);
          const active = ymd === selected;
          const isToday = ymd === todayYmd;
          const off = past || soldOut || loading;

          let look;
          if (past) look = "text-gray-300";
          else if (loading) look = "animate-pulse bg-gray-100 text-gray-300";
          else if (soldOut) look = "bg-gray-50 text-gray-400";
          else if (active) look = "bg-emerald-600 text-white shadow-md shadow-emerald-600/30 scale-105";
          else if (isToday) look = "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-300 hover:bg-amber-100";
          else look = "bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 hover:-translate-y-0.5";

          return (
            <button
              key={ymd}
              type="button"
              disabled={off}
              onClick={() => onSelect?.(ymd)}
              aria-label={soldOut ? ui.soldOutAria(d) : String(d)}
              className={[
                "flex h-10 flex-col items-center justify-center rounded-lg text-[13px] font-semibold leading-none transition duration-200",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40",
                off ? "cursor-not-allowed" : "active:scale-95",
                look,
              ].join(" ")}
            >
              {d}
              {soldOut && (
                <span className="mt-0.5 text-[7.5px] font-bold uppercase tracking-wide text-rose-400">
                  {ui.soldOut}
                </span>
              )}
              {isToday && !soldOut && !active && !loading && (
                <span className="mt-0.5 text-[7.5px] font-bold uppercase tracking-wide text-amber-600">
                  {ui.today}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
