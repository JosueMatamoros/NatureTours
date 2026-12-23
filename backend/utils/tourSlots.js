// Horarios de cada tour y reglas por horario (una sola fuente para
// disponibilidad y reservas).
import { nowPlusMsInBusinessZone, parseBookingDateTimeMs } from "./businessTime.js";

export const TOUR1_SLOTS = ["18:00", "20:00"];
export const TOUR2_SLOTS = ["08:00", "12:00", "15:00", "18:00"];
// Máximo de personas por horario sumando TODOS los canales (web, manual,
// GetYourGuide, Viator). Al llegar a 10 el horario se cierra solo en la web.
export const TOUR2_CAPACITY = 10;
export const MIN_BOOKING_LEAD_TIME_MS = 2 * 60 * 60 * 1000;

// Cabalgata de las 6 PM: +$20 por adulto, solo adultos, y se vende el mismo
// día solo hasta las 3 PM.
export const SUNSET_SLOT = "18:00";
export const SUNSET_SURCHARGE = 20;
export const SUNSET_SAME_DAY_CUTOFF = "15:00";
export const SUNSET_CAPACITY = 8;

// Lugares por horario (tour 2): 10, salvo la de las 6 PM que lleva 8.
export function slotCapacity(tourId, slot) {
  return isSunset(tourId, slot) ? SUNSET_CAPACITY : TOUR2_CAPACITY;
}

export function slotsForTour(tourId) {
  if (tourId === 1) return TOUR1_SLOTS;
  if (tourId === 2) return TOUR2_SLOTS;
  return TOUR1_SLOTS;
}

export const isSunset = (tourId, slot) => Number(tourId) === 2 && slot === SUNSET_SLOT;

// Momento (ms) a partir del cual ya no se puede comprar ese horario.
export function slotCutoffMs(tourId, date, slot) {
  if (isSunset(tourId, slot)) return parseBookingDateTimeMs(date, SUNSET_SAME_DAY_CUTOFF);
  return parseBookingDateTimeMs(date, slot) - MIN_BOOKING_LEAD_TIME_MS;
}

export function isSlotClosed(tourId, date, slot) {
  const cutoff = slotCutoffMs(tourId, date, slot);
  return !Number.isFinite(cutoff) || nowPlusMsInBusinessZone(0).toMillis() >= cutoff;
}
