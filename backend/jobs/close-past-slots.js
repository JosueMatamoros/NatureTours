// Cierre de horarios ya pasados (al terminar el día del tour):
//  - Guía asignado a mano que no confirmó ("pending") → queda confirmado (verde),
//    sin notificaciones: si se le olvidó marcar "Lo hago", igual hizo el tour.
//  - Publicaciones que nadie tomó → se cierran (el horario queda sin guía).
//  - Reservas que nadie marcó (ni "llegó" ni "no llegó") → "llegó" automático
//    3 horas después de la salida (arrived_auto). Solo tours de ayer en adelante.
// Además, en utils/slot-assign.js un guía ya no puede aceptar, rechazar ni
// tomar un tour pasado.
import { pool } from "../db.js";

const EVERY_MS = 10 * 60 * 1000;
const TODAY = `(now() AT TIME ZONE 'America/Costa_Rica')::date`;

export async function closePastSlots() {
  const c = await pool.query(
    `UPDATE slot_guides SET status = 'confirmed', confirmed_at = now(), updated_at = now()
      WHERE status = 'pending' AND tour_date < ${TODAY}`,
  );
  const o = await pool.query(
    `UPDATE slot_offers SET cancelled_at = now()
      WHERE taken_by IS NULL AND cancelled_at IS NULL AND tour_date < ${TODAY}`,
  );
  const a = await pool.query(
    `UPDATE bookings SET arrived = true, arrived_at = now(), arrived_auto = true, updated_at = now()
      WHERE status = 'paid' AND NOT arrived AND NOT no_show
        AND tour_date >= ${TODAY} - 1
        AND (tour_date + start_time) + interval '3 hours' < (now() AT TIME ZONE 'America/Costa_Rica')`,
  );
  if (c.rowCount || o.rowCount || a.rowCount) {
    console.log(`[tours pasados] ${c.rowCount} asignación(es) confirmada(s), ${o.rowCount} publicación(es) cerrada(s), ${a.rowCount} llegada(s) automática(s)`);
  }
  return { confirmed: c.rowCount, offersClosed: o.rowCount, autoArrived: a.rowCount };
}

export function startClosePastSlots() {
  const tick = () => closePastSlots().catch((e) => console.error("[tours pasados]", e.message));
  setTimeout(tick, 30 * 1000);
  setInterval(tick, EVERY_MS);
}
