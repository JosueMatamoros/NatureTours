// src/controllers/bookings.controller.js
import { pool } from "../db.js";
import { createBookingSchema, bookingIdSchema} from "../schemas/bookings.schema.js";
import {
  slotsForTour,
  slotCapacity,
  isSlotClosed,
  isSunset,
  SUNSET_SURCHARGE,
} from "../utils/tourSlots.js";

const BOOKING_HOLD_MINUTES = 20;

const reply = (status, body) => ({ status, body });

export async function createBooking(req, res) {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }

  const { status, body } = await insertPendingBooking(parsed.data);
  return res.status(status).json(body);
}

// Crea un booking 'pending' validando horario, anticipación mínima y
// disponibilidad. Lo usan la reserva normal y los links especiales
// (estos últimos pueden traer customSubtotal y specialLinkId).
// Devuelve { status, body } para que cada endpoint responda igual.
export async function insertPendingBooking({
  tourId,
  tourDate,
  startTime,
  adults,
  children,
  babies,
  resellerId = null,
  customSubtotal = null,
  specialLinkId = null,
}) {
  // Espacios ocupados: los bebés van con un adulto y no cuentan para la capacidad.
  const seats = adults + children;
  const allowedSlots = slotsForTour(tourId);
  // Los links especiales los crea el admin a propósito: no tienen ninguna
  // restricción (ni horario fijo, ni anticipación, ni cupo, ni solo-adultos de las 6 PM).
  const isSpecial = Boolean(specialLinkId);

  if (!isSpecial && !allowedSlots.includes(startTime)) {
    return reply(400, {
      ok: false,
      message: "Ese horario no es valido para este tour.",
    });
  }

  const closed = !isSpecial && isSlotClosed(tourId, tourDate, startTime);
  if (closed) {
    return reply(400, {
      ok: false,
      message: isSunset(tourId, startTime)
        ? "La cabalgata de las 6 PM se reserva el mismo día solo hasta las 3 PM."
        : "Las reservas deben hacerse con al menos 2 horas de anticipación.",
    });
  }

  // 6 PM: solo adultos.
  if (!isSpecial && isSunset(tourId, startTime) && (children > 0 || babies > 0)) {
    return reply(400, {
      ok: false,
      message: "La cabalgata de las 6 PM es solo para adultos (12+).",
    });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Si viene de un reseller, validar que exista y esté activo.
    if (resellerId) {
      const resellerQ = await client.query(
        `select 1 from resellers where id = $1 and active = true`,
        [resellerId]
      );

      if (resellerQ.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply(400, {
          ok: false,
          message: "Reseller inválido o inactivo.",
        });
      }
    }

    // 6 PM: precio de adulto + recargo (con el descuento del reseller, si hay).
    if (isSunset(tourId, startTime) && customSubtotal == null) {
      const priceQ = await client.query(
        `select round((t.price + $2) * (100 - coalesce(greatest(30 - r.commission, 0), 0)) / 100, 2) as p
         from tours t left join resellers r on r.id = $3
         where t.id = $1`,
        [tourId, SUNSET_SURCHARGE, resellerId || null]
      );
      customSubtotal = Number(priceQ.rows[0].p) * adults;
    }

    // Limpiar pendientes vencidos para calcular disponibilidad real.
    await client.query(
      `
      update bookings
      set status = 'expired',
          updated_at = now()
      where tour_id = $1
        and tour_date = $2::date
        and status = 'pending'
        and expires_at <= now();
      `,
      [tourId, tourDate]
    );

    if (tourId === 2) {
      // Tour 2 bloquea por capacidad por slot (fecha + horario).
      const slotLoadQ = await client.query(
        `
        select coalesce(sum(b.guests), 0)::int as guests_taken
        from bookings b
        where b.tour_id = $1
          and b.tour_date = $2::date
          and b.start_time = $3::time
          and b.status in ('paid','pending')
          and (b.status <> 'pending' or b.expires_at > now());
        `,
        [tourId, tourDate, startTime]
      );

      const guestsTaken = Number(slotLoadQ.rows[0]?.guests_taken ?? 0);

      // Check phantom guests override — acts as a phantom reservation reducing available slots
      let phantom = 0;
      try {
        const overrideQ = await client.query(
          `SELECT capacity_override FROM tour_slot_overrides
           WHERE tour_id = $1 AND tour_date = $2::date AND start_time = $3::time`,
          [tourId, tourDate, startTime]
        );
        if (overrideQ.rowCount > 0) {
          phantom = Number(overrideQ.rows[0].capacity_override);
        }
      } catch (_) {
        // table may not exist yet — no phantom guests
      }

      const effectiveCapacity = slotCapacity(tourId, startTime) - phantom;
      const remaining = Math.max(0, effectiveCapacity - guestsTaken);

      if (!isSpecial && seats > remaining) {
        await client.query("ROLLBACK");
        return reply(409, {
          ok: false,
          message:
            remaining === 0
              ? "Ese horario ya no tiene espacios disponibles."
              : `Solo quedan ${remaining} espacios disponibles para ese horario.`,
          remaining,
          capacity: effectiveCapacity,
        });
      }
    } else {
      // Tour 1 mantiene bloqueo por horario exacto.
      const existingBooking = await client.query(
        `
        select 1
        from bookings b
        where b.tour_id = $1
          and b.tour_date = $2::date
          and b.start_time = $3::time
          and b.status in ('paid','pending')
          and (b.status <> 'pending' or b.expires_at > now())
        limit 1;
        `,
        [tourId, tourDate, startTime]
      );

      if (!isSpecial && existingBooking.rowCount > 0) {
        await client.query("ROLLBACK");
        return reply(409, {
          ok: false,
          message: "Ese horario ya está ocupado. Elegí otro.",
        });
      }
    }

    // El trigger de la BD calcula guests (adults + children), subtotal, fee, total y deposit.
    const created = await client.query(
      `
      insert into bookings (tour_id, tour_date, start_time, adults, children, babies, status, expires_at, reseller_id, custom_subtotal, special_link_id)
      values ($1, $2::date, $3::time, $4, $5, $6, 'pending', now() + ($7 || ' minutes')::interval, $8, $9, $10)
      returning
        id, tour_id, tour_date, start_time, guests, adults, children, babies,
        subtotal, paypal_fee, total,
        status, expires_at, created_at, updated_at, deposit_amount;
      `,
      [
        tourId,
        tourDate,
        startTime,
        adults,
        children,
        babies,
        BOOKING_HOLD_MINUTES,
        resellerId || null,
        customSubtotal ?? null,
        specialLinkId ?? null,
      ]
    );

    await client.query("COMMIT");

    return reply(201, { ok: true, id: created.rows[0].id });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {}
    console.error(err);
    return reply(500, { ok: false, message: "Error creando booking" });
  } finally {
    client.release();
  }
}

export async function getBookingById(req, res) {
  const parsed = bookingIdSchema.safeParse(req.params);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }

  const { id } = parsed.data;

  try {
    const result = await pool.query(
      `
      select
        b.id, b.tour_id, t.name as tour_name,
        -- Precios por persona con descuento de reseller aplicado (si hay).
        round((t.price + case when b.tour_id = 2 and b.start_time = '18:00' then 20 else 0 end) * (100 - coalesce(greatest(30 - r.commission, 0), 0)) / 100, 2) as tour_price,
        round(coalesce(t.child_price, t.price) * (100 - coalesce(greatest(30 - r.commission, 0), 0)) / 100, 2) as tour_child_price,
        b.reseller_id, b.custom_subtotal, b.special_link_id,
        b.tour_date, b.start_time, b.guests,
        b.adults, b.children, b.babies,
        b.subtotal, b.paypal_fee, b.total,
        b.status, b.expires_at, b.created_at, b.updated_at, b.deposit_amount
      from bookings b
      join tours t on t.id = b.tour_id
      left join resellers r on r.id = b.reseller_id
      where b.id = $1;
      `,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ ok: false, message: "Booking no encontrado" });
    }

    return res.json({ ok: true, booking: result.rows[0] });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Error consultando booking" });
  }
}


export async function expireBooking(req, res) {
  const { id } = req.params;

  await pool.query(
    `
    update bookings
    set status = 'expired', updated_at = now()
    where id = $1 and status = 'pending'
    `,
    [id]
  );

  res.json({ ok: true });
}


export async function validateBooking(req, res) {
  const { id } = req.params;

  const r = await pool.query(
    `
    select id, status, expires_at
    from bookings
    where id = $1
    `,
    [id]
  );

  const booking = r.rows[0];
  if (!booking) return res.status(404).json({ ok: false, valid: false, reason: "not_found" });

  if (booking.status !== "pending") {
    return res.json({ ok: true, valid: false, reason: "not_pending" });
  }

  const expiresAt = new Date(booking.expires_at).getTime();
  const now = Date.now();

  const expired = !Number.isFinite(expiresAt) || now >= expiresAt;

  if (expired) {
    await pool.query(
      `
      update bookings
      set status = 'expired', updated_at = now()
      where id = $1 and status = 'pending'
      `,
      [id]
    );

    return res.json({ ok: true, valid: false, reason: "expired" });
  }

  const msLeft = Math.max(0, expiresAt - now);
  return res.json({ ok: true, valid: true, msLeft });
}
