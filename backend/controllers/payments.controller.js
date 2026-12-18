// src/controllers/payments.controller.js
import { pool } from "../db.js";
import { computeBalanceDue } from "../utils/balance.js";
import { createPaymentSchema } from "../schemas/payments.schema.js";
import { sendReceiptForPayment } from "./email.controller.js";
import { notifyBooking } from "../utils/whatsapp.js";
import { pushBookingToAdmins } from "../utils/push.js";
import { paypalConfigured, verifiedCapture } from "../utils/paypal.js";

export async function createPayment(req, res) {
  const parsed = createPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  const r = await recordBookingPayment(parsed.data, { source: "browser" });
  return res.status(r.status).json(r.body);
}

/**
 * Registra el pago de una reserva. Lo usan el navegador (POST /api/payments)
 * y el webhook de PayPal (respaldo si el navegador no alcanzó a avisar).
 * Es idempotente por paypal_order_id: si ya está registrado devuelve el mismo.
 * Si PayPal está configurado en el servidor, primero confirma con PayPal que
 * el cobro existe, está completado y es por el monto de la reserva.
 */
export async function recordBookingPayment(data, { source = "browser" } = {}) {
  const {
    bookingId,
    customerId,
    mode, // "deposit" | "full"
    paypalOrderId,
    status, // "completed"
  } = data;
  let { amount, paypalCaptureId } = data;

  if (String(status).toLowerCase() !== "completed") {
    return { status: 400, body: { ok: false, message: "El payment solo se registra si está completado" } };
  }

  // Ya registrado (el navegador y el webhook pueden llegar los dos).
  const existing = await pool.query(`SELECT id FROM payments WHERE paypal_order_id = $1`, [paypalOrderId]);
  if (existing.rowCount) return { status: 200, body: { ok: true, id: existing.rows[0].id, already: true } };

  if (paypalConfigured()) {
    try {
      const v = await verifiedCapture(paypalOrderId, { customIdPrefix: "nt|" });
      if (v.customId && !v.customId.startsWith(`nt|${bookingId}|`)) {
        throw Object.assign(new Error(`La orden es de otra reserva (${v.customId})`), { code: "foreign" });
      }
      amount = v.amount; // lo que PayPal dice que se cobró, no lo que dice el navegador
      paypalCaptureId = v.captureId;
    } catch (e) {
      console.error(`[pagos] ${source}: verificación PayPal falló para ${paypalOrderId}:`, e.message);
      if (e.auth) {
        // Si las credenciales del servidor fallan (mal puestas), no se bloquea el cobro: se registra como antes y se avisa.
        console.error("[pagos] ⚠️ credenciales de PayPal inválidas: pago registrado SIN verificar");
      } else {
      const transient = !e.code; // error de red/PayPal caído vs. pago inválido
      return {
        status: transient ? 502 : 400,
        body: { ok: false, message: transient ? "No se pudo verificar el pago con PayPal" : "Pago no válido", reason: e.code || "paypal_unavailable" },
      };
      }
    }
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const bookingQ = await client.query(
      `
      SELECT id, status, total, deposit_amount, reseller_id
      FROM bookings
      WHERE id = $1
      FOR UPDATE
      `,
      [bookingId],
    );

    if (bookingQ.rowCount === 0) {
      await client.query("ROLLBACK");
      return respond(404, { ok: false, message: "Booking no encontrado" });
    }

    const booking = bookingQ.rows[0];

    if (booking.status === "paid") {
      await client.query("ROLLBACK");
      return respond(409, {
        ok: false,
        message: "Este booking ya fue pagado",
      });
    }

    // Solo el primer pago avisa por WhatsApp (un saldo posterior no es reserva nueva).
    const prevPaymentsQ = await client.query(
      `SELECT 1 FROM payments WHERE booking_id = $1 AND status = 'completed' LIMIT 1`,
      [bookingId],
    );
    const isFirstPayment = prevPaymentsQ.rowCount === 0;

    const toNum = (v) => Number(v);
    const expectedAmount =
      mode === "full" ? toNum(booking.total) : toNum(booking.deposit_amount);

    const round2 = (n) => Math.round(n * 100) / 100;

    if (round2(amount) !== round2(expectedAmount)) {
      await client.query("ROLLBACK");
      return respond(400, {
        ok: false,
        message: "Monto incorrecto para el tipo de pago",
      });
    }

    // Snapshot de la comisión del reseller: % sobre el precio original
    // (sin descuento). Queda congelada aunque la comisión cambie después.
    let commissionAmount = null;
    if (booking.reseller_id) {
      const commissionQ = await client.query(
        `
        SELECT round(
          round(t.price * b.adults + COALESCE(t.child_price, t.price) * b.children, 2)
          * r.commission / 100, 2
        ) AS commission_amount
        FROM bookings b
        JOIN tours t ON t.id = b.tour_id
        JOIN resellers r ON r.id = b.reseller_id
        WHERE b.id = $1
        `,
        [bookingId],
      );
      commissionAmount = commissionQ.rows[0]?.commission_amount ?? null;
    }

    const paymentQ = await client.query(
      `
      INSERT INTO payments
        (booking_id, customer_id, mode, amount, paypal_order_id, paypal_capture_id, status,
         reseller_id, commission_amount, commission_status)
      VALUES
        ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id
      `,
      [
        bookingId,
        customerId || null,
        mode,
        amount,
        paypalOrderId,
        paypalCaptureId || null,
        status,
        // Se copia del booking: NULL = venta propia.
        booking.reseller_id || null,
        commissionAmount,
        booking.reseller_id ? "pending" : null,
      ],
    );

    // Link especial: es de un solo uso. Con el primer pago (completo o
    // depósito) queda desactivado y ya no sirve para otra reserva.
    await client.query(
      `UPDATE special_links SET active = false
       WHERE id = (SELECT special_link_id FROM bookings WHERE id = $1)`,
      [bookingId],
    );

    // Con el depósito la reserva ya queda CONFIRMADA ('paid'): el saldo se cobra
    // al llegar y se calcula desde los pagos (modo 'deposit'). Antes quedaba en
    // 'pending' y, al vencer su plazo, pasaba a 'expired' y liberaba el cupo
    // aunque el cliente ya había pagado.
    const nextBookingStatus = "paid";

    await client.query(
      `
      UPDATE bookings
      SET status = $2,
          updated_at = now()
      WHERE id = $1
      `,
      [bookingId, nextBookingStatus],
    );

    await client.query("COMMIT");

    const paymentId = paymentQ.rows[0].id;

    // Correos de confirmación desde el backend: se disparan aquí para no
    // depender de que el cliente llegue a la página de éxito (si cierra la
    // pestaña tras pagar, antes el correo nunca salía). La página de éxito
    // queda como reintento; email_sent evita duplicados.
    sendReceiptForPayment(paymentId).catch((e) => {
      console.error(`sendReceiptForPayment(${paymentId}) error:`, e);
    });

    // Aviso por WhatsApp de la reserva directa (no bloquea la respuesta).
    if (isFirstPayment) { notifyBooking(bookingId, "new"); pushBookingToAdmins(bookingId, "new"); }

    return respond(201, {
      ok: true,
      id: paymentId,
    });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {}

    // Carrera navegador vs. webhook: el otro ya lo insertó.
    if (err?.code === "23505") {
      const again = await pool.query(`SELECT id FROM payments WHERE paypal_order_id = $1`, [paypalOrderId]);
      if (again.rowCount) return respond(200, { ok: true, id: again.rows[0].id, already: true });
    }
    console.error(`[pagos] recordBookingPayment(${paypalOrderId}) error:`, err);
    return respond(500, {
      ok: false,
      message: "Error creando payment",
    });
  } finally {
    client.release();
  }
}

function respond(status, body) {
  return { status, body };
}

export async function getPaymentById(req, res) {
  const { id } = req.params;

  if (!id) {
    return res.status(400).json({ ok: false, message: "Falta id del payment" });
  }

  const client = await pool.connect();

  try {
    const q = await client.query(
      `
      SELECT
        p.id                AS reserva_id,
        p.paypal_capture_id AS paypal_capture_id,
        p.amount            AS amount,
        p.mode              AS mode,
        b.tour_date         AS fecha,
        b.start_time        AS hora,
        (b.adults + b.children + b.babies) AS personas,
        b.adults            AS adults,
        b.children          AS children,
        b.babies            AS babies,
        b.subtotal          AS subtotal,
        (b.custom_subtotal IS NOT NULL) AS custom_price,
        t.name              AS tour,
        round(t.price * (100 - COALESCE(GREATEST(30 - r.commission, 0), 0)) / 100, 2) AS price_per_person,
        round(COALESCE(t.child_price, t.price) * (100 - COALESCE(GREATEST(30 - r.commission, 0), 0)) / 100, 2) AS child_price,
        c.email             AS customer_email,
        c.name              AS customer_name,
        c.phone             AS customer_phone,
        b.tour_language     AS tour_language,
        b.guest_notes       AS guest_notes
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      JOIN tours t ON t.id = b.tour_id
      LEFT JOIN customers c ON c.id = p.customer_id
      LEFT JOIN resellers r ON r.id = p.reseller_id
      WHERE p.id = $1
      `,
      [id],
    );

    if (q.rowCount === 0) {
      return res
        .status(404)
        .json({ ok: false, message: "Payment no encontrado" });
    }

    const r = q.rows[0];

    return res.json({
      ok: true,
      receipt: {
        reservaId: r.reserva_id,
        paypalCaptureId: r.paypal_capture_id,
        amount: parseFloat(r.amount),
        mode: r.mode,
        tour: r.tour,
        personas: r.personas,
        adults: r.adults,
        children: r.children,
        babies: r.babies,
        subtotal: parseFloat(r.subtotal),
        customPrice: Boolean(r.custom_price),
        fecha: r.fecha,
        hora: r.hora,
        pricePerPerson: parseFloat(r.price_per_person),
        childPrice: parseFloat(r.child_price),
        customerEmail: r.customer_email ?? null,
        customerName: r.customer_name ?? null,
        customerPhone: r.customer_phone ?? null,
        tourLanguage: r.tour_language || "en",
        guestNotes: r.guest_notes || "",
      },
    });
  } catch (err) {
    console.error("getPaymentById error:", err);
    return res
      .status(500)
      .json({ ok: false, message: "Error obteniendo payment" });
  } finally {
    client.release();
  }
}

export async function getAllPayments(req, res) {
  const client = await pool.connect();

  try {
    const q = await client.query(
      `
      SELECT
      p.id                 AS payment_id,
      p.amount             AS amount,
      p.mode               AS mode,
      p.paypal_order_id    AS paypal_order_id,
      p.paypal_capture_id  AS paypal_capture_id,
      p.status             AS status,
      p.created_at         AS created_at,

      b.id                 AS booking_id,
      b.tour_date          AS tour_date,
      b.start_time         AS start_time,
      b.guests             AS guests,
      b.adults             AS adults,
      b.children           AS children,
      b.babies             AS babies,
      b.subtotal           AS subtotal,
      b.arrived            AS arrived,
      b.source             AS source,
      b.paid_override      AS paid_override,
      b.cash_collected_at  AS cash_collected_at,
      b.manual_paid        AS manual_paid,
      b.deposit_amount     AS deposit_amount,

      c.id                 AS customer_id,
      c.name               AS customer_name,
      c.phone              AS customer_phone,

      r.id                 AS reseller_id,
      r.name               AS reseller_name,
      r.commission         AS reseller_commission
    FROM payments p
    JOIN bookings b ON b.id = p.booking_id
    LEFT JOIN customers c ON c.id = p.customer_id
    LEFT JOIN resellers r ON r.id = p.reseller_id
    WHERE b.status <> 'cancelled'
    ORDER BY b.tour_date DESC, b.start_time DESC, p.created_at DESC;

      `,
    );

    return res.json({
      ok: true,
      payments: q.rows.map((r) => ({
        id: r.payment_id,
        amount: Number(r.amount),
        mode: r.mode,
        paypal: {
          orderId: r.paypal_order_id,
          captureId: r.paypal_capture_id,
        },
        status: r.status,

        booking: {
          id: r.booking_id,
          fecha: r.tour_date,
          hora: r.start_time,
          // personas = total de personas; seats = espacios que ocupan (sin bebés)
          personas: Number(r.adults) + Number(r.children) + Number(r.babies),
          seats: r.guests,
          adults: r.adults,
          children: r.children,
          babies: r.babies,
          subtotal: Number(r.subtotal),
          arrived: Boolean(r.arrived),
          source: r.source,
          // Saldo que falta pagar el día del tour (solo aplica a apartados).
          balanceDue: computeBalanceDue({ ...r, pay_mode: r.mode, pay_amount: r.amount }),
        },

        customer: r.customer_id
          ? { id: r.customer_id, name: r.customer_name, phone: r.customer_phone }
          : null,

        // null = venta propia
        reseller: r.reseller_id
          ? {
              id: r.reseller_id,
              name: r.reseller_name,
              commission: Number(r.reseller_commission),
            }
          : null,
      })),
    });
  } catch (err) {
    console.error("getAllPayments error:", err);
    return res
      .status(500)
      .json({ ok: false, message: "Error obteniendo payments" });
  } finally {
    client.release();
  }
}

// PATCH /api/payments/:id/preferences (público, con el id del pago)
// Después de pagar, el turista puede elegir el idioma del tour y dejar
// observaciones. Ambos son opcionales.
export async function updatePaymentPreferences(req, res) {
  const { id } = req.params;
  const language = req.body?.language;
  const notes = typeof req.body?.notes === "string" ? req.body.notes.trim().slice(0, 1000) : undefined;
  if (!/^[0-9a-f-]{36}$/i.test(id || "")) return res.status(404).json({ ok: false, message: "Payment no encontrado" });
  if (language !== undefined && !["en", "es"].includes(language)) {
    return res.status(400).json({ ok: false, message: "Idioma inválido" });
  }
  try {
    const q = await pool.query(
      `UPDATE bookings b
       SET tour_language = COALESCE($2, b.tour_language),
           guest_notes   = CASE WHEN $3::text IS NULL THEN b.guest_notes ELSE NULLIF($3::text, '') END,
           updated_at    = now()
       FROM payments p
       WHERE p.id = $1 AND b.id = p.booking_id
       RETURNING b.tour_language, b.guest_notes`,
      [id, language ?? null, notes === undefined ? null : notes]
    );
    if (!q.rowCount) return res.status(404).json({ ok: false, message: "Payment no encontrado" });
    return res.json({ ok: true, language: q.rows[0].tour_language || "en", notes: q.rows[0].guest_notes || "" });
  } catch (err) {
    console.error("updatePaymentPreferences error:", err);
    return res.status(500).json({ ok: false, message: "No se pudo guardar" });
  }
}
