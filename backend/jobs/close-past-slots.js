// Cierre de horarios ya pasados (al terminar el día del tour):
//  - Guía asignado a mano que no confirmó ("pending") → queda confirmado (verde),
//    sin notificaciones: si se le olvidó marcar "Lo hago", igual hizo el tour.
//  - Publicaciones que nadie tomó → se cierran (el horario queda sin guía).
//  - Reservas que nadie marcó (ni "llegó" ni "no llegó") → "llegó" automático
//    3 horas después de la salida (arrived_auto), si NO deben saldo. Solo tours
//    de ayer en adelante. Las que deben se marcan a mano: cobrado o "no llegó".
// Además, en utils/slot-assign.js un guía ya no puede aceptar, rechazar ni
// tomar un tour pasado.
import { pool } from "../db.js";
import { computeBalanceDue } from "../utils/balance.js";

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
  // Las que deben saldo NO: esas se marcan a mano (cobrado o "no llegó").
  const cand = await pool.query(
    `SELECT b.id, b.subtotal, b.source, b.manual_paid, b.paid_override, b.deposit_amount, b.cash_collected_at,
            pay.mode AS pay_mode, pay.amount AS pay_amount
       FROM bookings b
       LEFT JOIN LATERAL (
         SELECT p.mode, p.amount FROM payments p
          WHERE p.booking_id = b.id AND p.status = 'completed' ORDER BY p.created_at DESC LIMIT 1
       ) pay ON true
      WHERE b.status = 'paid' AND NOT b.arrived AND NOT b.no_show
        AND (b.source <> 'web' OR pay.mode IS NOT NULL)
        AND b.tour_date >= ${TODAY} - 1
        AND (b.tour_date + b.start_time) + interval '3 hours' < (now() AT TIME ZONE 'America/Costa_Rica')`,
  );
  const ids = cand.rows.filter((r) => computeBalanceDue(r) === 0).map((r) => r.id);
  const a = ids.length
    ? await pool.query(
        `UPDATE bookings SET arrived = true, arrived_at = now(), arrived_auto = true, updated_at = now()
          WHERE id = ANY($1::uuid[]) AND NOT arrived AND NOT no_show`,
        [ids],
      )
    : { rowCount: 0 };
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
