// Cierre de horarios ya pasados (al terminar el día del tour):
//  - Guía asignado a mano que no confirmó ("pending") → queda confirmado (verde),
//    sin notificaciones: si se le olvidó marcar "Lo hago", igual hizo el tour.
//  - Publicaciones que nadie tomó → se cierran (el horario queda sin guía).
// Además borra las conversaciones de Mensajes sin movimiento en 30 días.
// (Pasar lista NO se marca solo: "llegó", "no llegó" y "cobrar" son siempre a mano.)
// Además, en utils/slot-assign.js un guía ya no puede aceptar, rechazar ni
// tomar un tour pasado.
import { DateTime } from "luxon";
import { pool } from "../db.js";
import { purgeExpiredAlbums } from "../controllers/albums.controller.js";

// Una vez al día, a las 12:05 am de Costa Rica (solo cierra días anteriores, así
// que correrlo más seguido no hace nada nuevo y no deja dormir a Neon).
const ZONE = "America/Costa_Rica";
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
  // Mensajes: se borran las conversaciones sin movimiento en 30 días (el correo
  // sigue en Gmail). Las marcadas con ⚠️ "hay que hacer algo" no se borran.
  const m = await pool.query(
    `DELETE FROM mail_threads t
      WHERE NOT t.flagged
        AND coalesce((SELECT max(sent_at) FROM mail_messages mm WHERE mm.thread_id = t.id), t.last_at) < now() - interval '30 days'`,
  );
  if (m.rowCount) console.log(`[mensajes] ${m.rowCount} conversación(es) de hace más de 30 días borrada(s)`);
  // Fotos del tour: se borran a los 3 días (archivos en R2 y filas).
  await purgeExpiredAlbums().catch((e) => console.error("[fotos]", e.message));
  return { confirmed: c.rowCount, offersClosed: o.rowCount, mailDeleted: m.rowCount };
}

export function startClosePastSlots() {
  const tick = () => closePastSlots().catch((e) => console.error("[tours pasados]", e.message));
  setTimeout(tick, 30 * 1000); // al arrancar (por si el servidor estuvo apagado a medianoche)
  const scheduleNext = () => {
    const now = DateTime.now().setZone(ZONE);
    let next = now.startOf("day").plus({ minutes: 5 });
    if (next <= now) next = next.plus({ days: 1 });
    setTimeout(() => {
      tick();
      scheduleNext();
    }, next.diff(now).as("milliseconds"));
  };
  scheduleNext();
}
