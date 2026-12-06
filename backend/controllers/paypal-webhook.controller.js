// POST /api/paypal/webhook — respaldo de los cobros de PayPal.
//
// El navegador cobra y le avisa al servidor (POST /api/payments). Si ese aviso
// nunca llega (cerró la pestaña, se fue el internet, el servidor falló), este
// webhook registra el pago igual, manda los correos y avisa a los admins.
//
// La app de PayPal también la usa otro negocio: solo se tocan cobros con
// custom_id "nt|…" (reservas) o "ntc|…" (pagos personalizados).
import { pool } from "../db.js";
import { verifyWebhook } from "../utils/paypal.js";
import { recordBookingPayment } from "./payments.controller.js";
import { pushToAdmins } from "../utils/push.js";

const avisar = (title, body) =>
  pushToAdmins({ title, body, url: "/matamoros/reservaciones", tag: `paypal-${Date.now()}` }).catch(() => {});

export async function paypalWebhook(req, res) {
  const event = req.body || {};

  let valid = false;
  try {
    valid = await verifyWebhook(req.headers, event);
  } catch (e) {
    console.error("[paypal-webhook] no se pudo verificar la firma:", e.message);
    return res.status(503).json({ ok: false }); // PayPal reintenta
  }
  if (!valid) {
    console.warn("[paypal-webhook] firma inválida, descartado", event?.id);
    return res.status(401).json({ ok: false });
  }

  if (event.event_type !== "PAYMENT.CAPTURE.COMPLETED") {
    return res.json({ ok: true, ignored: event.event_type });
  }

  const cap = event.resource || {};
  const customId = String(cap.custom_id || "");
  const orderId = cap.supplementary_data?.related_ids?.order_id;
  const amount = Number(cap.amount?.value);

  if (!orderId || !(customId.startsWith("nt|") || customId.startsWith("ntc|"))) {
    return res.json({ ok: true, ignored: "no es de NatureTours" });
  }

  // Pago personalizado: los datos del cliente solo los tiene el navegador.
  // Se le da tiempo de avisar; si no aparece, se avisa a los admins.
  if (customId.startsWith("ntc|")) {
    setTimeout(async () => {
      try {
        const q = await pool.query(`select 1 from custom_payments where paypal_order_id = $1`, [orderId]);
        if (!q.rowCount) {
          console.error(`[paypal-webhook] pago personalizado ${orderId} cobrado pero no registrado`);
          avisar("⚠️ Pago de PayPal sin registrar", `Pago personalizado de $${amount} (orden ${orderId}). Revisar en PayPal.`);
        }
      } catch (e) {
        console.error("[paypal-webhook] revisión de pago personalizado:", e.message);
      }
    }, 3 * 60 * 1000);
    return res.json({ ok: true, deferred: true });
  }

  const [, bookingId, mode, customerId] = customId.split("|");
  const r = await recordBookingPayment(
    {
      bookingId,
      customerId: customerId || null,
      mode,
      amount,
      paypalOrderId: orderId,
      paypalCaptureId: cap.id,
      status: "completed",
    },
    { source: "webhook" }
  );

  if (r.status >= 500) return res.status(503).json({ ok: false }); // reintentar
  if (r.body?.ok && !r.body.already) {
    console.log(`[paypal-webhook] pago ${orderId} registrado por el webhook (el navegador no avisó)`);
  }
  if (!r.body?.ok) {
    // Cobrado en PayPal pero no se pudo asociar (ej. la reserva ya estaba pagada
    // con otra orden = cobro doble). Alguien tiene que revisarlo/reembolsar.
    console.error(`[paypal-webhook] cobro ${orderId} no registrado:`, r.body);
    avisar("⚠️ Cobro de PayPal para revisar", `$${amount} · orden ${orderId}\n${r.body?.message || "No se pudo registrar"}. Posible cobro doble: revisar y reembolsar.`);
  }
  return res.json({ ok: true });
}
