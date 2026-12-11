// src/controllers/customers.controller.js
import { pool } from "../db.js";
import { createCustomerSchema } from "../schemas/customers.schema.js";

export async function upsertCustomer(req, res) {
  const parsed = createCustomerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }

  const { name, email, phone } = parsed.data;

  try {
    const result = await pool.query(
      `
      insert into customers (name, email, phone)
      values ($1, $2, $3)
      on conflict (email)
      do update set
        name = excluded.name,
        phone = excluded.phone
      returning id;
      `,
      [name, email, phone || null]
    );

    const id = result.rows[0].id;

    // Une el contacto a la reserva pendiente: si no termina de pagar, el job
    // de pagos abandonados (jobs/abandoned-checkouts.js) avisa y le escribe.
    const bookingId = req.body?.bookingId;
    if (typeof bookingId === "string" && /^[0-9a-f-]{36}$/i.test(bookingId)) {
      await pool
        .query(`UPDATE bookings SET contact_customer_id = $1 WHERE id = $2 AND status = 'pending'`, [id, bookingId])
        .catch((e) => console.error("contact_customer_id:", e.message));
    }

    return res.json({ ok: true, id });
  } catch (err) {
    console.error("upsertCustomer error:", err);
    return res.status(500).json({ ok: false, message: "Error creando customer" });
  }
}
