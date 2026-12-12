import { useEffect, useMemo, useRef, useState } from "react";
import { FiUsers, FiCalendar, FiClock } from "react-icons/fi";
import GuestCounterRow from "../ui/GuestCounterRow";
import BookingCalendar from "./BookingCalendar";
import { useNavigate } from "react-router-dom";
import { useLang, useFlow } from "../../i18n/lang";

// Textos de la tarjeta de reserva en los dos idiomas.
const UI = {
  en: {
    until: (t) => `until ${t}`,
    closed: "Closed", soldOut: "Sold out", notEnough: "Not enough spots", closingSoon: "Closing soon", almostFull: "Almost full", available: "Available",
    sunsetSameDay: "The 6 PM ride can be booked the same day only until 3 PM.",
    leadTime: "Bookings must be made at least 2 hours in advance.",
    justFilled: "Sorry, that time just filled up. Please pick another time or date.",
    createFailed: "We couldn't create the booking. Please try again.",
    title: "Book Tour", perAdult: "/ adult",
    kidsLine: (p) => `Kids (4–12) $${p} · Babies free`, sunsetOnly: "6 PM ride · adults only",
    pickDate: "Select a date", pickTime: "Select a time",
    sunsetSlot: (x) => `+$${x} · Adults only`,
    sunsetNote: (p) => `6 PM ride: $${p} per adult. Adults only (ages 12+). Same-day bookings close at 3 PM.`,
    guests: "Guests", adults: "Adults", adultAges: (sunset) => (sunset ? "Ages 12+" : "Ages 13+"),
    children: "Children", childAges: (p) => `Ages 4–12 · $${p}`, notAt6: "Not available at 6 PM",
    babies: "Babies", babyAges: "Under 4 · Free, rides with an adult",
    kidsWelcome: "Traveling with kids? They are welcome on the 8 AM, 12 PM and 3 PM rides.",
    adultN: (n) => (n === 1 ? "adult" : "adults"), childN: (n) => (n === 1 ? "child" : "children"), babyN: (n) => (n === 1 ? "baby" : "babies"),
    free: "Free", checking: "Checking availability...", confirm: "Confirm Booking", noCharge: "You won't be charged yet",
  },
  es: {
    until: (t) => `hasta las ${t}`,
    closed: "Cerrado", soldOut: "Agotado", notEnough: "No hay espacio suficiente", closingSoon: "Cierra pronto", almostFull: "Casi lleno", available: "Disponible",
    sunsetSameDay: "La cabalgata de las 6 p. m. se puede reservar el mismo día solo hasta las 3 p. m.",
    leadTime: "Las reservas se hacen con al menos 2 horas de anticipación.",
    justFilled: "Lo sentimos, ese horario se acaba de llenar. Elige otra hora u otra fecha.",
    createFailed: "No pudimos crear la reserva. Inténtalo de nuevo.",
    title: "Reservar tour", perAdult: "/ adulto",
    kidsLine: (p) => `Niños (4–12) $${p} · Bebés gratis`, sunsetOnly: "Cabalgata de las 6 p. m. · solo adultos",
    pickDate: "Elige una fecha", pickTime: "Elige una hora",
    sunsetSlot: (x) => `+$${x} · Solo adultos`,
    sunsetNote: (p) => `Cabalgata de las 6 p. m.: $${p} por adulto. Solo adultos (12 años o más). El mismo día se reserva hasta las 3 p. m.`,
    guests: "Personas", adults: "Adultos", adultAges: (sunset) => (sunset ? "12 años o más" : "13 años o más"),
    children: "Niños", childAges: (p) => `De 4 a 12 años · $${p}`, notAt6: "No disponible a las 6 p. m.",
    babies: "Bebés", babyAges: "Menores de 4 · Gratis, van con un adulto",
    kidsWelcome: "¿Viajas con niños? Son bienvenidos en las cabalgatas de las 8 a. m., 12 m. y 3 p. m.",
    adultN: (n) => (n === 1 ? "adulto" : "adultos"), childN: (n) => (n === 1 ? "niño" : "niños"), babyN: (n) => (n === 1 ? "bebé" : "bebés"),
    free: "Gratis", checking: "Revisando disponibilidad...", confirm: "Confirmar reserva", noCharge: "Todavía no se te cobra nada",
  },
};

// Hora de cada horario en español ("8:00 AM" → "8:00 a. m.").
const TIME_ES = { "8:00 AM": "8:00 a. m.", "10:00 AM": "10:00 a. m.", "12:00 PM": "12:00 m.", "2:00 PM": "2:00 p. m.", "3:00 PM": "3:00 p. m.", "5:00 PM": "5:00 p. m.", "6:00 PM": "6:00 p. m.", "8:00 PM": "8:00 p. m.", "10:00 PM": "10:00 p. m." };
import { createBooking } from "../../../services/bookings.api";
import { getAvailabilityBlocked } from "../../../services/availability.api";

// Tour 1 (Night Walk): slots fijos PM
const fixedSlotsTour1 = [
  { id: 1, startTime: "18:00", time: "6:00 PM", until: "8:00 PM" },
  { id: 2, startTime: "20:00", time: "8:00 PM", until: "10:00 PM" },
];

// Tour 2 (cabalgata). El de las 6 PM cuesta $20 más por adulto, es solo
// para adultos y el mismo día se vende solo hasta las 3 PM.
const SUNSET_EXTRA = 20;
const fixedSlotsTour2 = [
  { id: 1, startTime: "08:00", time: "8:00 AM", until: "10:00 AM" },
  { id: 2, startTime: "12:00", time: "12:00 PM", until: "2:00 PM" },
  { id: 3, startTime: "15:00", time: "3:00 PM", until: "5:00 PM" },
  { id: 4, startTime: "18:00", time: "6:00 PM", until: "8:00 PM", sunset: true, cutoff: "15:00", capacity: 8 },
];

const MIN_BOOKING_LEAD_TIME_MS = 2 * 60 * 60 * 1000;
// Con 4 o menos lugares mostramos "Almost full". Nunca mostramos el número
// exacto: así no se nota si el horario ya tiene gente o está vacío.
const ALMOST_FULL_AT = 4;

const localMs = (ymd, hm) => new Date(`${ymd}T${hm}:00`).getTime();

// Momento en que se cierra la venta de ese horario (ms).
function slotCloseMs(ymd, slot) {
  if (slot.cutoff) return localMs(ymd, slot.cutoff);
  return localMs(ymd, slot.startTime) - MIN_BOOKING_LEAD_TIME_MS;
}

// ¿Ya cerró la venta de ese horario?
function isSlotClosed(ymd, slot) {
  if (!ymd || !slot) return false;
  const close = slotCloseMs(ymd, slot);
  return !Number.isFinite(close) || Date.now() >= close;
}

// Falta menos de una hora para que cierre la venta: avisamos "Closing soon".
const CLOSING_SOON_MS = 60 * 60 * 1000;
function isClosingSoon(ymd, slot) {
  if (!ymd || !slot) return false;
  const left = slotCloseMs(ymd, slot) - Date.now();
  return left > 0 && left <= CLOSING_SOON_MS;
}

function monthRangeYMD(dateObj) {
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth();
  const pad = (n) => String(n).padStart(2, "0");
  const last = new Date(y, m + 1, 0).getDate();
  return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(last)}` };
}

// `reseller` (opcional): { id, name, phone, discount } — aplica el descuento
// del reseller a los precios y asocia el booking a su id. El botón de
// WhatsApp escribe al teléfono del reseller (o al nuestro si no tiene).
export default function ReserveTourCard({ tour, reseller = null }) {
  const isTour2 = Number(tour?.id) === 2;
  const baseCapacity = isTour2 ? Number(tour?.capacity) || 16 : 12;

  const [slot, setSlot] = useState(null);
  // Desglose por edad: adultos (13+), niños (4–12) y bebés (<4, gratis).
  // El tour requiere mínimo 2 personas (adultos + niños), por eso arranca en 2.
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [babies, setBabies] = useState(0);
  const [selectedDate, setSelectedDate] = useState(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [blockedByDay, setBlockedByDay] = useState(() => new Map());
  const [fullDays, setFullDays] = useState(() => new Set());
  const [remainingByDateAndSlot, setRemainingByDateAndSlot] = useState(() => new Map());
  const [dayCapacity, setDayCapacity] = useState(baseCapacity);
  const [monthLoading, setMonthLoading] = useState(true);
  const reqId = useRef(0);

  // Re-render cada minuto para que los horarios se cierren a tiempo.
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const navigate = useNavigate();
  const lang = useLang();
  const ui = UI[lang];
  const flow = useFlow();
  const hora = (t) => (lang === "es" ? TIME_ES[t] ?? t : t);
  const tourId = Number(tour?.id);

  // Descuento del reseller: (30 - commission)%. Sin reseller no hay descuento.
  const discountPct = Number(reseller?.discount) || 0;
  const round2 = (n) => Math.round(n * 100) / 100;
  const applyDiscount = (p) => round2(((Number(p) || 0) * (100 - discountPct)) / 100);
  const fmtPrice = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

  const timeSlots = tourId === 2 ? fixedSlotsTour2 : fixedSlotsTour1;
  const selectedSlot = timeSlots.find((t) => t.id === slot) || null;
  const isSunsetSelected = Boolean(selectedSlot?.sunset);

  const adultPrice = applyDiscount(tour?.price);
  const sunsetPrice = applyDiscount(Number(tour?.price) + SUNSET_EXTRA);
  const childPrice = applyDiscount(tour?.childPrice ?? tour?.price);
  const adultPriceNow = isSunsetSelected ? sunsetPrice : adultPrice;

  // Los bebés van con un adulto: no pagan ni ocupan espacio.
  const seats = adults + children;
  const total = round2(adults * adultPriceNow + children * childPrice);

  const blockedSlotsForSelectedDay = useMemo(() => {
    if (!selectedDate) return new Set();
    return new Set((blockedByDay.get(selectedDate) ?? []).map((s) => String(s).trim()));
  }, [blockedByDay, selectedDate]);

  // Días sin reservas no vienen en la respuesta: ahí queda la capacidad
  // completa del horario (16, o 8 a las 6 PM).
  const remainingFor = (ymd, startTime) => {
    if (!isTour2) return null;
    const cap = timeSlots.find((t) => t.startTime === startTime)?.capacity ?? dayCapacity;
    const bySlot = remainingByDateAndSlot.get(ymd);
    return Number(bySlot?.get(startTime) ?? cap);
  };

  const remainingForSelectedSlot =
    selectedDate && selectedSlot ? remainingFor(selectedDate, selectedSlot.startTime) : null;

  const maxGuestsSelectable = !isTour2
    ? 12
    : remainingForSelectedSlot == null
    ? dayCapacity
    : Math.max(0, Math.min(selectedSlot?.capacity ?? dayCapacity, remainingForSelectedSlot));

  // Cada mes que se pide queda guardado: volver a él es instantáneo, y el
  // mes siguiente se pide apenas carga el actual, así al tocar «›» ya está.
  // Lo guardado se muestra al toque y se refresca por detrás (sin el gris).
  const monthCache = useRef(new Map());

  function applyMonth(data) {
    const map = new Map();
    const set = new Set();
    const remainingSlotMap = new Map();

    setDayCapacity(Number.isFinite(Number(data?.capacity)) ? Number(data.capacity) : baseCapacity);

    for (const day of data?.days ?? []) {
      const date = String(day.date).trim();
      const blocked = (day.blocked ?? []).map((s) => String(s).trim());
      if (blocked.length > 0) map.set(date, blocked);
      if (day.isFull) set.add(date);

      const bySlot = new Map();
      for (const [slotTime, remaining] of Object.entries(day.slotRemaining || {})) {
        const n = Number(remaining);
        if (Number.isFinite(n)) bySlot.set(String(slotTime).trim(), Math.max(0, n));
      }
      if (bySlot.size > 0) remainingSlotMap.set(date, bySlot);
    }

    setBlockedByDay(map);
    setFullDays(set);
    setRemainingByDateAndSlot(remainingSlotMap);
  }

  function fetchMonth(monthDate) {
    const { from, to } = monthRangeYMD(monthDate);
    const p = getAvailabilityBlocked({ tourId, from, to }).then((data) => {
      monthCache.current.set(from, { data, at: Date.now() });
      return data;
    });
    return { from, p };
  }

  function prefetchMonth(monthDate) {
    const { from } = monthRangeYMD(monthDate);
    const hit = monthCache.current.get(from);
    if (hit && Date.now() - hit.at < 60_000) return;
    fetchMonth(monthDate).p.catch(() => {});
  }

  async function loadMonthAvailability(monthDate, { fresh = false } = {}) {
    if (!tourId) return;
    const id = ++reqId.current;
    const { from } = monthRangeYMD(monthDate);
    const hit = monthCache.current.get(from);

    if (hit && !fresh) {
      applyMonth(hit.data);
      setMonthLoading(false);
    } else {
      setMonthLoading(true);
    }

    try {
      const data = await fetchMonth(monthDate).p;
      if (id !== reqId.current) return; // llegó tarde: ya se pidió otro mes
      applyMonth(data);
      prefetchMonth(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 15));
    } catch (e) {
      console.error("availability error:", e);
    } finally {
      if (id === reqId.current) setMonthLoading(false);
    }
  }

  useEffect(() => {
    if (!tourId) return;
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    loadMonthAvailability(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourId]);

  function slotState(t) {
    if (!selectedDate) return { disabled: true, label: "" };
    if (isSlotClosed(selectedDate, t)) return { disabled: true, label: ui.closed, tone: "off" };
    if (blockedSlotsForSelectedDay.has(t.startTime)) return { disabled: true, label: ui.soldOut, tone: "off" };
    const left = remainingFor(selectedDate, t.startTime);
    if (left === 0) return { disabled: true, label: ui.soldOut, tone: "off" };
    if (left != null && left < seats) return { disabled: true, label: ui.notEnough, tone: "off" };
    if (isClosingSoon(selectedDate, t)) return { disabled: false, label: ui.closingSoon, tone: "soon" };
    if (left != null && left <= ALMOST_FULL_AT) return { disabled: false, label: ui.almostFull, tone: "low" };
    return { disabled: false, label: ui.available, tone: "ok" };
  }

  const selectedState = selectedSlot ? slotState(selectedSlot) : null;
  const isComplete = Boolean(
    selectedDate && selectedSlot && !selectedState?.disabled && seats >= 2 && seats <= maxGuestsSelectable
  );

  // 6 PM: solo adultos.
  useEffect(() => {
    if (!isSunsetSelected) return;
    setChildren(0);
    setBabies(0);
  }, [isSunsetSelected]);

  // Ajustar el desglose cuando cambia la disponibilidad del slot.
  useEffect(() => {
    if (!isTour2 || maxGuestsSelectable <= 0) return;
    setAdults((prev) => Math.max(1, Math.min(prev, maxGuestsSelectable)));
  }, [isTour2, maxGuestsSelectable]);

  useEffect(() => {
    if (!isTour2 || maxGuestsSelectable <= 0) return;
    setChildren((prev) => Math.max(0, Math.min(prev, maxGuestsSelectable - adults)));
  }, [isTour2, maxGuestsSelectable, adults]);

  // Cada bebé debe ir acompañado por un adulto.
  useEffect(() => {
    setBabies((prev) => Math.min(prev, adults));
  }, [adults]);

  async function handleConfirm() {
    setError("");

    if (!tourId || Number.isNaN(tourId)) {
      setError("tourId inválido (tour.id no viene bien).");
      return;
    }
    if (!selectedDate || !selectedSlot) return;

    if (isSlotClosed(selectedDate, selectedSlot)) {
      setError(
        selectedSlot.sunset
          ? ui.sunsetSameDay
          : ui.leadTime
      );
      return;
    }

    try {
      setLoading(true);

      // Confirmar con el servidor que el día/horario sigue disponible antes
      // de pasar al pago (por si alguien reservó mientras tanto).
      if (isTour2) {
        const fresh = await getAvailabilityBlocked({ tourId, from: selectedDate, to: selectedDate });
        const day = (fresh?.days ?? []).find((d) => String(d.date).trim() === selectedDate);
        const left = day?.slotRemaining?.[selectedSlot.startTime];
        const blocked = (day?.blocked ?? []).includes(selectedSlot.startTime);
        if (blocked || (left != null && Number(left) < seats)) {
          setError(ui.justFilled);
          loadMonthAvailability(new Date(`${selectedDate}T12:00:00`), { fresh: true });
          return;
        }
      }

      const response = await createBooking({
        tourId,
        tourDate: selectedDate,
        startTime: selectedSlot.startTime,
        adults,
        children,
        babies,
        resellerId: reseller?.id ?? null,
      });
      const data = response?.data ?? response;
      const newBookingId = data?.id;

      if (!newBookingId) {
        console.error("Respuesta real del backend (data):", data);
        throw new Error("Respuesta sin booking id");
      }

      // El botón de salir en PaymentPage regresa aquí (carrito), no al home.
      const backTo = reseller?.id ? flow("reseller", reseller.id) : `${flow("checkout")}?tourType=${tourId}`;
      navigate(flow("payment", newBookingId), { state: { backTo } });
    } catch (e) {
      console.error("Booking error:", e?.response?.status, e?.response?.data);
      const backendMsg = e?.response?.data?.message || e?.response?.data?.error?.message || null;
      setError(lang === "es" ? ui.createFailed : backendMsg || e?.message || ui.createFailed);
    } finally {
      setLoading(false);
    }
  }

  const toneText = { ok: "text-emerald-700", low: "text-amber-600", soon: "text-rose-600", off: "text-gray-400" };
  const toneDot = { ok: "bg-emerald-500", low: "bg-amber-500", soon: "bg-rose-500 animate-pulse", off: "bg-gray-300" };

  return (
    <aside className="w-full h-fit mt-4 overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-[0_10px_35px_rgba(6,78,59,0.10)] md:mt-0 md:max-w-sm">
      <div className="flex items-end justify-between bg-gradient-to-br from-emerald-50 to-white px-5 pb-3 pt-4">
        <h3 className="text-lg font-bold text-gray-900">{ui.title}</h3>
        <div className="text-right">
          <div className="flex items-baseline justify-end gap-1">
            {discountPct > 0 && (
              <span className="text-sm text-gray-500 line-through decoration-red-500 decoration-2">${tour.price}</span>
            )}
            <span key={adultPriceNow} className="nt-pop inline-block text-2xl font-bold text-emerald-600">${fmtPrice(adultPriceNow)}</span>
            <span className="text-sm text-gray-500">{ui.perAdult}</span>
          </div>
          {childPrice !== adultPrice && (
            <Plegable abierto={!isSunsetSelected}>
              <p className="text-[11px] text-gray-500">{ui.kidsLine(fmtPrice(childPrice))}</p>
            </Plegable>
          )}
          <Plegable abierto={isSunsetSelected}>
            <p className="text-[11px] font-medium text-amber-700">{ui.sunsetOnly}</p>
          </Plegable>
        </div>
      </div>

      <div className="space-y-5 px-5 py-5">
        <section className="space-y-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <FiCalendar className="h-4 w-4 text-emerald-600" />
            {ui.pickDate}
          </label>
          <BookingCalendar
            selected={selectedDate}
            fullDaysSet={fullDays}
            loading={monthLoading}
            onMonthChange={(m) => loadMonthAvailability(m)}
            onSelect={(ymd) => {
              setSelectedDate(ymd);
              setSlot(null);
              setError("");
            }}
          />
        </section>

        {selectedDate && (
          <section key={selectedDate} className="nt-fade-in space-y-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
              <FiClock className="h-4 w-4 text-emerald-600" />
              {ui.pickTime}
            </label>

            <div className="grid grid-cols-2 gap-2">
              {timeSlots.map((t, i) => {
                const active = slot === t.id;
                const st = slotState(t);
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={st.disabled}
                    onClick={() => setSlot(t.id)}
                    style={{ animationDelay: `${i * 50}ms` }}
                    className={[
                      "nt-rise relative flex flex-col rounded-2xl border px-3 py-2.5 text-left transition duration-200",
                      "focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30",
                      st.disabled
                        ? "cursor-not-allowed border-gray-100 bg-gray-50"
                        : active
                        ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600"
                        : t.sunset
                        ? "border-amber-200 bg-gradient-to-br from-amber-50/80 to-white hover:-translate-y-0.5 hover:border-amber-400 active:scale-[0.97]"
                        : "border-gray-200 bg-white hover:-translate-y-0.5 hover:border-emerald-400 active:scale-[0.97]",
                    ].join(" ")}
                  >
                    <span className={["text-[15px] font-bold leading-tight", st.disabled ? "text-gray-400" : "text-gray-900"].join(" ")}>
                      {hora(t.time)}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      {t.sunset ? ui.sunsetSlot(SUNSET_EXTRA) : ui.until(hora(t.until))}
                    </span>
                    {st.label && (
                      <span className={["mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold", toneText[st.tone]].join(" ")}>
                        <span className={["h-1.5 w-1.5 rounded-full", toneDot[st.tone]].join(" ")} />
                        {st.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {isSunsetSelected && (
              <p className="nt-fade-in rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-4 text-amber-800">
                {ui.sunsetNote(fmtPrice(sunsetPrice))}
              </p>
            )}

          </section>
        )}

        <section className="space-y-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <FiUsers className="h-4 w-4 text-emerald-600" />
            {ui.guests}
          </label>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <GuestCounterRow
              label={ui.adults}
              sublabel={`${ui.adultAges(isSunsetSelected)} · $${fmtPrice(adultPriceNow)}`}
              value={adults}
              onDecrease={() => setAdults((a) => Math.max(1, a - 1))}
              onIncrease={() => setAdults((a) => a + 1)}
              decreaseDisabled={adults <= 1 || seats <= 2 || loading}
              increaseDisabled={seats >= maxGuestsSelectable || loading || maxGuestsSelectable <= 0}
            />
            {/* Niños y bebés se pliegan (con animación) en el paseo de las 6 PM */}
            <Plegable abierto={!isSunsetSelected}>
              <div className="border-t border-gray-100">
            <GuestCounterRow
              label={ui.children}
              sublabel={isSunsetSelected ? ui.notAt6 : ui.childAges(fmtPrice(childPrice))}
              value={children}
              onDecrease={() => setChildren((c) => Math.max(0, c - 1))}
              onIncrease={() => setChildren((c) => c + 1)}
              decreaseDisabled={children <= 0 || seats <= 2 || loading}
              increaseDisabled={
                isSunsetSelected || seats >= maxGuestsSelectable || loading || maxGuestsSelectable <= 0
              }
            />
            <div className="border-t border-gray-100" />
            <GuestCounterRow
              label={ui.babies}
              sublabel={isSunsetSelected ? ui.notAt6 : ui.babyAges}
              value={babies}
              onDecrease={() => setBabies((b) => Math.max(0, b - 1))}
              onIncrease={() => setBabies((b) => Math.min(adults, b + 1))}
              decreaseDisabled={babies <= 0 || loading}
              increaseDisabled={isSunsetSelected || babies >= adults || loading}
            />
              </div>
            </Plegable>
            <Plegable abierto={isSunsetSelected}>
              <p className="border-t border-gray-100 bg-amber-50/60 px-4 py-2.5 text-xs text-amber-800">
                {ui.kidsWelcome}
              </p>
            </Plegable>
          </div>
        </section>

        <section className="rounded-2xl bg-gray-50 px-4 py-3 text-sm">
          <div className="space-y-1.5">
            <div className="flex justify-between text-gray-600">
              <span>
                ${fmtPrice(adultPriceNow)} x {adults} {ui.adultN(adults)}
              </span>
              <span key={adults * adultPriceNow} className="nt-pop inline-block font-medium text-gray-900">${round2(adults * adultPriceNow)}</span>
            </div>
            {children > 0 && (
              <div className="nt-fade-in flex justify-between text-gray-600">
                <span>
                  ${fmtPrice(childPrice)} x {children} {ui.childN(children)}
                </span>
                <span className="font-medium text-gray-900">${round2(children * childPrice)}</span>
              </div>
            )}
            {babies > 0 && (
              <div className="nt-fade-in flex justify-between text-gray-600">
                <span>
                  {babies} {ui.babyN(babies)}
                </span>
                <span className="font-medium text-emerald-600">{ui.free}</span>
              </div>
            )}
          </div>
          <div className="mt-2 flex justify-between border-t border-gray-200 pt-2 text-base font-semibold">
            <span className="text-gray-900">Total</span>
            <span key={total} className="nt-pop inline-block text-emerald-600">${total}</span>
          </div>
        </section>

        <button
          type="button"
          disabled={!isComplete || loading}
          onClick={handleConfirm}
          className={[
            "w-full rounded-2xl py-3 text-sm font-semibold transition duration-200",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30",
            isComplete && !loading
              ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-700 active:scale-[0.98]"
              : "cursor-not-allowed bg-gray-200 text-gray-500",
          ].join(" ")}
        >
          {loading
            ? ui.checking
            : isComplete
            ? ui.confirm
            : !selectedDate
            ? ui.pickDate
            : ui.pickTime}
        </button>

        {error ? (
          <p className="nt-fade-in text-center text-xs text-red-600">{error}</p>
        ) : (
          <p className="text-center text-xs text-gray-400">{ui.noCharge}</p>
        )}
      </div>
    </aside>
  );
}

// Contenido que se abre y cierra suave (grid-rows 0fr → 1fr, con fundido).
function Plegable({ abierto, children }) {
  return (
    <div
      aria-hidden={!abierto}
      className={`grid transition-all duration-300 ease-out motion-reduce:transition-none ${
        abierto ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="overflow-hidden" inert={!abierto ? true : undefined}>{children}</div>
    </div>
  );
}
