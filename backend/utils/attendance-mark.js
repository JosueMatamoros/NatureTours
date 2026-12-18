// Pasar lista: "Llegó" / "No llegó", compartido entre el panel (Asistencia) y
// el portal de guías.
//  - arrived: true/false → llegó (verde) o lo desmarca. Marcar "llegó" quita el "no llegó".
//  - noShow: true → no llegó (desde el día del tour; queda quién lo marcó). En
//    Caballos el grupo deja de contar; sus caballos pasan a espacios vacíos.
//    noShow: false → lo deshace.
// Nada se marca solo: llegó, no llegó y cobrado son siempre a mano.
import { z } from "zod";
import { pool } from "../db.js";
import { computeBalanceDue } from "./balance.js";
import { rehomeNoShowHorses } from "./horse-noshow.js";

export const markSchema = z
  .object({ arrived: z.boolean().optional(), noShow: z.boolean().optional(), collected: z.boolean().optional() })
  .refine((v) => [v.arrived, v.noShow, v.collected].filter((x) => x !== undefined).length === 1, "Mandá arrived, noShow o collected");

const fail = (status, message) => Object.assign(new Error(message), { status });
const IS_DAY = `b.tour_date <= (now() AT TIME ZONE 'America/Costa_Rica')::date`;

/** guideId = null → sin restricción (admin o supervisor). */
export async function markAttendance({ bookingId, arrived, noShow, by, guideId = null }) {
  const pre = await pool.query(
    `SELECT ${IS_DAY} AS started,
            ($2::uuid IS NULL OR EXISTS (
              SELECT 1 FROM slot_guides sg WHERE sg.guide_id = $2 AND sg.tour_id = b.tour_id
                AND sg.tour_date = b.tour_date AND sg.start_time = b.start_time)) AS allowed
       FROM bookings b WHERE b.id = $1`,
    [bookingId, guideId],
  );
  const p = pre.rows[0];
  if (!p) throw fail(404, "Reserva no encontrada");
  if (!p.allowed) throw fail(403, "Reserva no asignada a este guía");
  if (noShow === true && !p.started) throw fail(409, "Se marca el día del tour");

  const a = arrived ?? null;
  const n = noShow ?? null;
  const q = await pool.query(
    `UPDATE bookings SET
       arrived    = CASE WHEN $2::boolean IS NOT NULL THEN $2 WHEN $3::boolean IS TRUE THEN false ELSE arrived END,
       arrived_at = CASE WHEN $2::boolean IS TRUE THEN now()
                         WHEN $2::boolean IS FALSE OR $3::boolean IS TRUE THEN NULL ELSE arrived_at END,
       arrived_auto = false,
       no_show    = CASE WHEN $3::boolean IS NOT NULL THEN $3 WHEN $2::boolean IS TRUE THEN false ELSE no_show END,
       no_show_at = CASE WHEN $3::boolean IS TRUE THEN now()
                         WHEN $3::boolean IS FALSE OR $2::boolean IS TRUE THEN NULL ELSE no_show_at END,
       no_show_by = CASE WHEN $3::boolean IS TRUE THEN $4
                         WHEN $3::boolean IS FALSE OR $2::boolean IS TRUE THEN NULL ELSE no_show_by END,
       updated_at = now()
     WHERE id = $1
     RETURNING id, arrived, arrived_at, no_show`,
    [bookingId, a, n, by || null],
  );
  // "No llegó": ese grupo deja de contar en Caballos. Sus caballos asignados NO
  // se borran: pasan a los espacios vacíos de los otros grupos (o a "Extra").
  if (noShow === true) await rehomeNoShowHorses(bookingId);
  const r = q.rows[0];
  return { id: r.id, arrived: r.arrived, arrivedAt: r.arrived_at, noShow: r.no_show };
}

/**
 * Saldo cobrado el día del tour (efectivo / SINPE). collected=true guarda cuánto
 * se cobró (el saldo de ese momento), quién y cuándo, y marca "llegó".
 * Solo desde el día del tour. collected=false lo deshace.
 */
export async function markCollected({ bookingId, collected, by, guideId = null }) {
  const pre = await pool.query(
    `SELECT b.subtotal, b.source, b.manual_paid, b.paid_override, b.deposit_amount, b.cash_collected_at,
            pay.mode AS pay_mode, pay.amount AS pay_amount,
            b.tour_date <= (now() AT TIME ZONE 'America/Costa_Rica')::date AS is_day,
            ($2::uuid IS NULL OR EXISTS (
              SELECT 1 FROM slot_guides sg WHERE sg.guide_id = $2 AND sg.tour_id = b.tour_id
                AND sg.tour_date = b.tour_date AND sg.start_time = b.start_time)) AS allowed
       FROM bookings b
       LEFT JOIN LATERAL (
         SELECT p.mode, p.amount FROM payments p
          WHERE p.booking_id = b.id AND p.status = 'completed' ORDER BY p.created_at DESC LIMIT 1
       ) pay ON true
      WHERE b.id = $1`,
    [bookingId, guideId],
  );
  const p = pre.rows[0];
  if (!p) throw fail(404, "Reserva no encontrada");
  if (!p.allowed) throw fail(403, "Reserva no asignada a este guía");

  if (!collected) {
    await pool.query(
      `UPDATE bookings SET cash_collected_at = NULL, cash_collected_by = NULL, cash_collected_amount = NULL, updated_at = now()
        WHERE id = $1`,
      [bookingId],
    );
    return { id: bookingId, collected: null };
  }
  if (p.cash_collected_at) throw fail(409, "Ya estaba marcado como cobrado");
  if (!p.is_day) throw fail(409, "Se cobra el día del tour");
  const due = computeBalanceDue(p);
  if (!(due > 0)) throw fail(409, "Esta reserva no debe nada");

  await pool.query(
    `UPDATE bookings SET cash_collected_at = now(), cash_collected_by = $2, cash_collected_amount = $3,
            arrived = true, arrived_at = COALESCE(arrived_at, now()), arrived_auto = false,
            no_show = false, no_show_at = NULL, no_show_by = NULL, updated_at = now()
      WHERE id = $1`,
    [bookingId, by || null, due],
  );
  return { id: bookingId, arrived: true, noShow: false, collected: { by: by || null, amount: due } };
}
