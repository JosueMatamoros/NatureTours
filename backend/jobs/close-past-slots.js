// Cierre de horarios ya pasados (al terminar el día del tour):
//  - Guía asignado a mano que no confirmó ("pending") → queda confirmado (verde),
//    sin notificaciones: si se le olvidó marcar "Lo hago", igual hizo el tour.
//  - Publicaciones que nadie tomó → se cierran (el horario queda sin guía).
// (Pasar lista NO se marca solo: "llegó", "no llegó" y "cobrar" son siempre a mano.)
// Además, en utils/slot-assign.js un guía ya no puede aceptar, rechazar ni
// tomar un tour pasado.
import { pool } from "../db.js";

const EVERY_MS = 60 * 60 * 1000; // cada hora (deja dormir a Neon)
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
  if (c.rowCount || o.rowCount) {
    console.log(`[tours pasados] ${c.rowCount} asignación(es) confirmada(s), ${o.rowCount} publicación(es) cerrada(s)`);
  }
  return { confirmed: c.rowCount, offersClosed: o.rowCount };
}

export function startClosePastSlots() {
  const tick = () => closePastSlots().catch((e) => console.error("[tours pasados]", e.message));
  setTimeout(tick, 30 * 1000);
  setInterval(tick, EVERY_MS);
}
