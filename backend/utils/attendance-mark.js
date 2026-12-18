// Pasar lista: "Llegó" / "No llegó", compartido entre el panel (Asistencia) y
// el portal de guías.
//  - arrived: true/false → llegó (verde) o lo desmarca. Marcar "llegó" quita el "no llegó".
//  - noShow: true → no llegó (solo cuando el tour ya empezó; queda quién lo marcó).
//    noShow: false → lo deshace.
// Lo que nadie marca queda en verde solo después del tour (jobs/close-past-slots.js).
import { z } from "zod";
import { pool } from "../db.js";

export const markSchema = z
  .object({ arrived: z.boolean().optional(), noShow: z.boolean().optional() })
  .refine((v) => (v.arrived === undefined) !== (v.noShow === undefined), "Mandá arrived o noShow");

const fail = (status, message) => Object.assign(new Error(message), { status });
const STARTED = `(b.tour_date + b.start_time) <= (now() AT TIME ZONE 'America/Costa_Rica')`;

/** guideId = null → sin restricción (admin o supervisor). */
export async function markAttendance({ bookingId, arrived, noShow, by, guideId = null }) {
  const pre = await pool.query(
    `SELECT ${STARTED} AS started,
            ($2::uuid IS NULL OR EXISTS (
              SELECT 1 FROM slot_guides sg WHERE sg.guide_id = $2 AND sg.tour_id = b.tour_id
                AND sg.tour_date = b.tour_date AND sg.start_time = b.start_time)) AS allowed
       FROM bookings b WHERE b.id = $1`,
    [bookingId, guideId],
  );
  const p = pre.rows[0];
  if (!p) throw fail(404, "Reserva no encontrada");
  if (!p.allowed) throw fail(403, "Reserva no asignada a este guía");
  if (noShow === true && !p.started) throw fail(409, "Todavía no empieza el tour");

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
  const r = q.rows[0];
  return { id: r.id, arrived: r.arrived, arrivedAt: r.arrived_at, noShow: r.no_show };
}
