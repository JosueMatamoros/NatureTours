// "No llegó" en Caballos: el grupo deja de contar, pero los caballos ya
// asignados NO se borran. El guía no sabe qué caballo es de qué grupo (solo
// pone caballos en los espacios), así que si a ese grupo le habían puesto
// caballos, los montaron otros: se mueven a los espacios VACÍOS de los otros
// grupos del mismo horario. Lo que se "borra" son los espacios vacíos.
// Si no hay espacios vacíos, el caballo queda como "Extra" (nunca se pierde).
import { pool } from "../db.js";

function ridersOf(b) {
  const n = Number(b.adults || 0) + Number(b.children || 0);
  if (n > 0) return Math.min(n, 30);
  return Math.max(Math.min(Number(b.guests || 0) - Number(b.babies || 0), 30), 1);
}

/** Reacomoda los caballos de una reserva marcada "no llegó". Devuelve cuántos movió. */
export async function rehomeNoShowHorses(bookingId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const own = await client.query(
      `SELECT id, tour_id, to_char(tour_date,'YYYY-MM-DD') AS d, to_char(start_time,'HH24:MI') AS t, seat
         FROM tour_horses WHERE booking_id = $1 ORDER BY seat FOR UPDATE`,
      [bookingId],
    );
    if (!own.rowCount) {
      await client.query("COMMIT");
      return 0;
    }
    const { tour_id: tourId, d, t } = own.rows[0];

    // Espacios vacíos de los demás grupos que sí cuentan (mismo criterio que Caballos).
    const groups = await client.query(
      `SELECT b.id, b.adults, b.children, b.babies, b.guests
         FROM bookings b
         LEFT JOIN LATERAL (
           SELECT p.mode FROM payments p WHERE p.booking_id = b.id AND p.status = 'completed'
           ORDER BY p.created_at DESC LIMIT 1
         ) pay ON true
        WHERE b.tour_id = $1 AND b.tour_date = $2::date AND b.start_time = $3::time
          AND b.id <> $4 AND b.status <> 'cancelled' AND NOT b.no_show
          AND (b.source <> 'web' OR pay.mode IS NOT NULL)
        ORDER BY b.start_time, b.created_at`,
      [tourId, d, t, bookingId],
    );
    const taken = new Set(
      (await client.query(
        `SELECT seat FROM tour_horses WHERE tour_id = $1 AND tour_date = $2::date AND start_time = $3::time`,
        [tourId, d, t],
      )).rows.map((r) => r.seat),
    );
    const free = [];
    for (const g of groups.rows) {
      for (let i = 1; i <= ridersOf(g); i++) {
        const seat = `b:${g.id}:${i}`;
        if (!taken.has(seat)) free.push({ seat, bookingId: g.id });
      }
    }
    let extra = 1;
    const nextExtra = () => {
      while (taken.has(`x:${extra}`)) extra++;
      const s = `x:${extra}`;
      taken.add(s);
      return s;
    };

    for (const row of own.rows) {
      const dest = free.shift();
      if (dest) {
        await client.query(`UPDATE tour_horses SET seat = $2, booking_id = $3, role = 'cliente' WHERE id = $1`, [row.id, dest.seat, dest.bookingId]);
      } else {
        await client.query(`UPDATE tour_horses SET seat = $2, booking_id = NULL, role = 'extra' WHERE id = $1`, [row.id, nextExtra()]);
      }
    }
    await client.query("COMMIT");
    return own.rowCount;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
