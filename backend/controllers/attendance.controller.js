// src/controllers/attendance.controller.js
//
// Control de asistencia del día. A diferencia de /api/payments (que solo lista
// pagos), esto se arma desde bookings para incluir también las reservas
// MANUALES (sin pago en línea) y para poder marcar quién va llegando.
//
// Fuentes que entran a la lista de un día:
//   - source='web' que tengan al menos un pago completado (reserva confirmada).
//   - source<>'web' (manual / channel): siempre entran.
// Los holds web abandonados (sin pago) NO aparecen.
import { pool } from "../db.js";
import { markAttendance, markCollected, markSchema } from "../utils/attendance-mark.js";
import { computeBalanceDue, computePaid } from "../utils/balance.js";
import {
  attendanceDateSchema,
  manualBookingSchema,
} from "../schemas/attendance.schema.js";

const round2 = (n) => Math.round(Number(n) * 100) / 100;

// Deuda a cobrar el DÍA del tour: ver utils/balance.js

function mapRow(row) {
  const isManual = row.source === "manual";
  const paid = isManual || row.paid_override != null ? computePaid(row) : Number(row.pay_amount || 0);
  const balanceDue = computeBalanceDue(row);

  return {
    id: row.id,
    tourId: row.tour_id,
    tourName: row.tour_name,
    tourDate: row.tour_date,
    startTime: row.start_time,
    started: Boolean(row.started),
    isDay: Boolean(row.is_day),
    // OTA: no está pagada hasta que llega el recibo (Viator; GYG paga por mes).
    otaPaid: Number(row.ota_paid_amount || 0) > 0,
    source: row.source,
    paymentType: isManual ? "manual" : row.pay_mode || "full",
    adults: Number(row.adults),
    children: Number(row.children),
    babies: Number(row.babies),
    guests: Number(row.guests),
    subtotal: round2(row.subtotal),
    paid: round2(paid),
    balanceDue,
    owes: balanceDue > 0,
    arrived: Boolean(row.arrived),
    arrivedAt: row.arrived_at,
    arrivedAuto: Boolean(row.arrived_auto),
    noShow: Boolean(row.no_show),
    noShowBy: row.no_show_by || null,
    collected: row.cash_collected_at
      ? { at: row.cash_collected_at, by: row.cash_collected_by, amount: Number(row.cash_collected_amount || 0) }
      : null,
    // Correos al cliente (solo web): recordatorio 24 h antes, reseña 24 h después.
    reviewSkip: Boolean(row.review_skip),
    reviewSentAt: row.review_requested_at || null,
    reminderSentAt: row.reminder_sent_at || null,
    // Idioma del tour (null = inglés) y observaciones del turista
    tourLanguage: row.tour_language || null,
    guestNotes: row.guest_notes || null,
    customer: {
      // Web usa customers; manual y OTAs (gyg/viator) usan manual_*.
      name: row.source === "web" ? row.customer_name : row.manual_name,
      phone: row.source === "web" ? row.customer_phone : row.manual_phone,
    },
    reseller: row.reseller_id
      ? { id: row.reseller_id, name: row.reseller_name }
      : null,
  };
}

// GET /api/attendance?date=YYYY-MM-DD
export async function getAttendance(req, res) {
  const parsed = attendanceDateSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }

  try {
    const q = await pool.query(
      `
      SELECT
        b.id,
        b.tour_id,
        t.name                          AS tour_name,
        to_char(b.tour_date,'YYYY-MM-DD') AS tour_date,
        to_char(b.start_time,'HH24:MI')   AS start_time,
        (b.tour_date + b.start_time) <= (now() AT TIME ZONE 'America/Costa_Rica') AS started,
        b.tour_date <= (now() AT TIME ZONE 'America/Costa_Rica')::date AS is_day,
        (SELECT sum(v.amount) FROM viator_payout_lines v WHERE v.ref = b.external_ref) AS ota_paid_amount,
        b.adults, b.children, b.babies, b.guests,
        b.subtotal, b.deposit_amount,
        b.status                        AS booking_status,
        b.source,
        b.arrived, b.arrived_at, b.arrived_auto, b.no_show, b.no_show_by,
        b.manual_name, b.manual_phone, b.tour_language, b.guest_notes, b.manual_paid, b.paid_override, b.cash_collected_at, b.cash_collected_by, b.cash_collected_amount,
        b.review_skip, b.review_requested_at, b.reminder_sent_at,
        b.reseller_id,
        r.name                          AS reseller_name,
        pay.mode                        AS pay_mode,
        pay.amount                      AS pay_amount,
        c.name                          AS customer_name,
        c.phone                         AS customer_phone
      FROM bookings b
      JOIN tours t ON t.id = b.tour_id
      LEFT JOIN resellers r ON r.id = b.reseller_id
      LEFT JOIN LATERAL (
        SELECT p.mode, p.amount, p.customer_id
        FROM payments p
        WHERE p.booking_id = b.id AND p.status = 'completed'
        ORDER BY p.created_at DESC
        LIMIT 1
      ) pay ON true
      LEFT JOIN customers c ON c.id = pay.customer_id
      WHERE b.tour_date = $1::date
        AND b.status <> 'cancelled'
        AND (b.source <> 'web' OR pay.mode IS NOT NULL)
      ORDER BY b.start_time, b.created_at
      `,
      [parsed.data.date],
    );

    return res.json({
      ok: true,
      date: parsed.data.date,
      reservations: q.rows.map(mapRow),
    });
  } catch (err) {
    console.error("getAttendance error:", err);
    return res.status(500).json({ ok: false, message: "Error obteniendo asistencia" });
  }
}

// PATCH /api/attendance/:bookingId  { arrived } | { noShow }
export async function setArrived(req, res) {
  const parsed = markSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  try {
    const by = req.user?.username || (req.user?.guideId ? await guideName(req.user.guideId) : "Admin");
    const args = { bookingId: req.params.bookingId, ...parsed.data, by };
    const r = parsed.data.collected !== undefined ? await markCollected(args) : await markAttendance(args);
    return res.json({ ok: true, ...r });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ ok: false, message: err.message });
    if (err.code === "22P02") return res.status(400).json({ ok: false, message: "Id inválido" });
    console.error("setArrived error:", err);
    return res.status(500).json({ ok: false, message: "Error marcando asistencia" });
  }
}

async function guideName(id) {
  const q = await pool.query(`SELECT name FROM guides WHERE id = $1`, [id]).catch(() => null);
  return q?.rows[0]?.name || "Admin";
}

// POST /api/attendance/manual — alta manual de una reserva.
// El trigger de la BD calcula guests/subtotal/total/deposit. status='paid'
// para que ocupe cupo siempre (no expira). La deuda vive en manual_paid.
export async function createManualBooking(req, res) {
  const parsed = manualBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }

  const { tourId, tourDate, startTime, name, phone, adults, children, babies, paid } =
    parsed.data;

  try {
    const q = await pool.query(
      `
      INSERT INTO bookings
        (tour_id, tour_date, start_time, adults, children, babies,
         status, source, manual_name, manual_phone, manual_paid, expires_at)
      VALUES
        ($1, $2::date, $3::time, $4, $5, $6,
         'paid', 'manual', $7, $8, $9, NULL)
      RETURNING id, subtotal, total, deposit_amount
      `,
      [tourId, tourDate, startTime, adults, children, babies, name, phone || null, round2(paid)],
    );

    const r = q.rows[0];
    const balanceDue = Math.max(round2(Number(r.subtotal) - round2(paid)), 0);

    return res.status(201).json({
      ok: true,
      id: r.id,
      subtotal: round2(r.subtotal),
      paid: round2(paid),
      balanceDue,
    });
  } catch (err) {
    console.error("createManualBooking error:", err);
    return res.status(500).json({ ok: false, message: "Error creando reserva manual" });
  }
}

// PATCH /api/attendance/review-skip  { ids: [bookingId…], skip: boolean }
// "No pedir reseña" a una reserva o a todo un tour (por si el cliente no se fue contento).
export async function setReviewSkip(req, res) {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x) => typeof x === "string").slice(0, 200) : [];
  const skip = req.body?.skip;
  if (!ids.length || typeof skip !== "boolean") {
    return res.status(400).json({ ok: false, message: "Mandá ids y skip" });
  }
  try {
    const r = await pool.query(`UPDATE bookings SET review_skip = $2, updated_at = now() WHERE id = ANY($1::uuid[])`, [ids, skip]);
    return res.json({ ok: true, updated: r.rowCount, skip });
  } catch (err) {
    console.error("setReviewSkip error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo guardar" });
  }
}
