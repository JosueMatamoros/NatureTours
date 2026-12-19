// Ingesta de reservas de OTAs (GetYourGuide / Viator) desde el correo.
// Un script en Gmail (Apps Script) reenvía cada correo a este endpoint; acá se
// parsea y se inserta/cancela en la BD. Dedup por external_ref (idempotente).
import { pool } from "../db.js";
import { parseOtaEmail } from "../ota/ota-parser.js";
import { notifyBooking } from "../utils/whatsapp.js";
import { pushBookingToAdmins } from "../utils/push.js";
import { parseViatorAdvice, recordViatorAdvice } from "../utils/viator-advice.js";
import { saveAdviceLines, reviewAdvice, sendAdviceReview } from "../utils/viator-review.js";
import { parseGygPayment, recordGygPayment, reviewGygPayment, sendGygReview } from "../utils/gyg-payment.js";

// POST /api/ota/inbound   header: x-ota-token
// body: { from, subject, body }
export async function otaInbound(req, res) {
  const token = req.headers["x-ota-token"];
  if (!process.env.OTA_INGEST_TOKEN || token !== process.env.OTA_INGEST_TOKEN) {
    return res.status(401).json({ ok: false, message: "Token inválido" });
  }

  const { from = "", subject = "", body = "", backfill = false, attachments = [] } = req.body || {};

  // Pago semanal de Viator (Excel adjunto) → se anota solo en Finanzas.
  if (/finance@viator\.com/i.test(from) && /payment advice/i.test(subject)) {
    try {
      const xlsx = (Array.isArray(attachments) ? attachments : []).find((a) => /\.xlsx$/i.test(a?.name || ""));
      if (!xlsx?.data) return res.status(422).json({ ok: false, message: "Falta el Excel adjunto" });
      const advice = await parseViatorAdvice(Buffer.from(xlsx.data, "base64"));
      if (!advice) return res.status(422).json({ ok: false, message: "No se pudo leer el Excel" });
      const r = await recordViatorAdvice(advice);
      // Revisión línea por línea (correo + push), solo la primera vez que entra.
      try {
        if (await saveAdviceLines(advice)) await sendAdviceReview(await reviewAdvice(advice.payDate));
      } catch (e) {
        console.error("viator review error:", e);
      }
      return res.json({ ok: true, action: `payment-${r.action}`, ...r });
    } catch (err) {
      console.error("viator advice error:", err);
      return res.status(500).json({ ok: false, message: "Error anotando el pago" });
    }
  }

  // Pago mensual de GetYourGuide → Finanzas + revisión contra el sistema.
  const gyg = parseGygPayment({ from, subject, body });
  if (gyg) {
    try {
      const isNew = await recordGygPayment(gyg);
      if (isNew) await sendGygReview(await reviewGygPayment(gyg));
      return res.json({ ok: true, action: isNew ? "gyg-payment-recorded" : "gyg-payment-already", ...gyg });
    } catch (err) {
      console.error("gyg payment error:", err);
      return res.status(500).json({ ok: false, message: "Error anotando el pago de GYG" });
    }
  }

  const parsed = parseOtaEmail({ from, subject, body });
  if (!parsed) {
    return res.json({ ok: true, ignored: true }); // no es una reserva OTA reconocible
  }

  try {
    // Relleno de precios (correos viejos re-enviados por `rellenarPrecios` del
    // Apps Script): SOLO completa el precio de reservas que ya existen. Nunca
    // crea, cancela ni notifica.
    if (backfill) {
      // También completa el correo de relevo (Viator/GYG) de reservas viejas.
      let emailFilled = false;
      if (parsed.kind === "confirmation" && parsed.email) {
        const e = await pool.query(`UPDATE bookings SET ota_email = $2 WHERE external_ref = $1 AND ota_email IS NULL`, [parsed.externalRef, parsed.email]);
        emailFilled = e.rowCount > 0;
      }
      if (parsed.kind !== "confirmation" || parsed.net == null) {
        return res.json({ ok: true, action: emailFilled ? "email-filled" : "backfill-skip", ref: parsed.externalRef });
      }
      const u = await pool.query(
        `UPDATE bookings SET ota_gross = $2, ota_net = $3, updated_at = now()
         WHERE external_ref = $1 AND ota_net IS NULL`,
        [parsed.externalRef, parsed.gross, parsed.net],
      );
      return res.json({ ok: true, action: u.rowCount ? "price-filled" : emailFilled ? "email-filled" : "backfill-skip", ref: parsed.externalRef });
    }

    if (parsed.kind === "cancellation") {
      const q = await pool.query(
        `UPDATE bookings
         SET status = 'cancelled', cancelled_at = now(), updated_at = now()
         WHERE external_ref = $1 AND status <> 'cancelled'
         RETURNING id`,
        [parsed.externalRef],
      );
      if (q.rowCount) { notifyBooking(q.rows[0].id, "cancelled"); pushBookingToAdmins(q.rows[0].id, "cancelled"); }
      // Siempre se recuerda la cancelación: si la confirmación llega (o se
      // procesa) después, la reserva se crea ya cancelada.
      await pool.query(
        `INSERT INTO ota_cancellations (external_ref, provider) VALUES ($1, $2)
         ON CONFLICT (external_ref) DO NOTHING`,
        [parsed.externalRef, parsed.provider],
      );
      return res.json({ ok: true, action: q.rowCount ? "cancelled" : "cancel-noop", ref: parsed.externalRef });
    }

    // ¿Ya llegó la cancelación de esta reserva? (correos fuera de orden)
    const preCancelled = (
      await pool.query(`SELECT 1 FROM ota_cancellations WHERE external_ref = $1`, [parsed.externalRef])
    ).rowCount > 0;

    // Confirmación → insertar una sola vez (dedup por external_ref). Si ya
    // estaba cancelada, se guarda como cancelada y no se notifica.
    const q = await pool.query(
      `INSERT INTO bookings
         (tour_id, tour_date, start_time, adults, children, babies,
          status, source, manual_name, manual_phone, manual_paid, expires_at, external_ref,
          cancelled_at, ota_gross, ota_net, ota_email)
       VALUES ($1,$2::date,$3::time,$4,$5,$6,
               CASE WHEN $11 THEN 'cancelled' ELSE 'paid' END,
               $7,$8,$9,0,NULL,$10,
               CASE WHEN $11 THEN now() ELSE NULL END,
               $12,$13,$14)
       ON CONFLICT (external_ref) WHERE external_ref IS NOT NULL DO NOTHING
       RETURNING id`,
      [
        parsed.tourId, parsed.date, parsed.time,
        parsed.adults, parsed.children, parsed.babies,
        parsed.provider, parsed.name, parsed.phone, parsed.externalRef,
        preCancelled, parsed.gross, parsed.net, parsed.email || null,
      ],
    );
    // Reserva repetida (p. ej. re-envío del Apps Script): completa el correo si faltaba.
    if (!q.rowCount && parsed.email) {
      await pool.query(`UPDATE bookings SET ota_email = $2 WHERE external_ref = $1 AND ota_email IS NULL`, [parsed.externalRef, parsed.email]);
    }
    if (q.rowCount && !preCancelled) { notifyBooking(q.rows[0].id, "new"); pushBookingToAdmins(q.rows[0].id, "new"); }
    return res.json({
      ok: true,
      action: q.rowCount ? (preCancelled ? "created-cancelled" : "created") : "duplicate",
      ref: parsed.externalRef,
      provider: parsed.provider,
    });
  } catch (err) {
    console.error("otaInbound error:", err);
    return res.status(500).json({ ok: false, message: "Error importando la reserva" });
  }
}
