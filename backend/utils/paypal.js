// Cliente mínimo de la API REST de PayPal (servidor).
//
// Sirve para dos cosas:
//  1. Verificar que un pago que reporta el navegador existe de verdad,
//     está completado y es por el monto correcto (antes se le creía al navegador).
//  2. Verificar la firma de los webhooks de PayPal.
//
// Si faltan PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET, paypalConfigured() es
// false y el sistema funciona como antes (sin verificación), para que un
// deploy sin las variables no rompa los cobros.
//
// La app de PayPal la comparte otro negocio (tour de chocolate). Por eso cada
// orden de NatureTours lleva custom_id con prefijo "nt|" (reservas) o
// "ntc|" (pagos personalizados) y todo lo demás se ignora.

const BASE = () =>
  (process.env.PAYPAL_ENV || "live").toLowerCase() === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";

export function paypalConfigured() {
  return Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
}

let tokenCache = { value: null, exp: 0 };

async function accessToken() {
  if (tokenCache.value && Date.now() < tokenCache.exp) return tokenCache.value;
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const r = await fetch(`${BASE()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    // Credenciales malas o PayPal caído: quien llama decide no bloquear el cobro.
    throw Object.assign(new Error(`PayPal token ${r.status}`), { auth: true });
  }
  const j = await r.json();
  tokenCache = { value: j.access_token, exp: Date.now() + (Number(j.expires_in || 300) - 60) * 1000 };
  return tokenCache.value;
}

async function paypal(method, path, body) {
  const r = await fetch(`${BASE()}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(`PayPal ${method} ${path} → ${r.status} ${j?.name || ""}`);
    err.status = r.status;
    throw err;
  }
  return j;
}

export const getOrder = (orderId) => paypal("GET", `/v2/checkout/orders/${encodeURIComponent(orderId)}`);

/**
 * Lee la orden en PayPal y devuelve el cobro completado, o lanza un error
 * con un mensaje claro. `expected` = { amount, customIdPrefix }.
 */
export async function verifiedCapture(orderId, { amount, customIdPrefix } = {}) {
  let order;
  try {
    order = await getOrder(orderId);
  } catch (e) {
    // 404/422 = la orden no existe en esta cuenta: pago inválido, no "PayPal caído".
    if (e.status === 404 || e.status === 422) throw Object.assign(e, { code: "not_found" });
    throw e;
  }
  const unit = order?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  if (order?.status !== "COMPLETED" || capture?.status !== "COMPLETED") {
    throw Object.assign(new Error(`Orden ${orderId} no completada (${order?.status}/${capture?.status})`), { code: "not_completed" });
  }
  if (capture.amount?.currency_code !== "USD") {
    throw Object.assign(new Error(`Moneda inesperada ${capture.amount?.currency_code}`), { code: "currency" });
  }
  const paid = Math.round(Number(capture.amount.value) * 100) / 100;
  if (amount != null && paid !== Math.round(Number(amount) * 100) / 100) {
    throw Object.assign(new Error(`Monto cobrado ${paid} ≠ esperado ${amount}`), { code: "amount" });
  }
  const customId = unit?.custom_id || capture?.custom_id || "";
  if (customIdPrefix && customId && !customId.startsWith(customIdPrefix)) {
    throw Object.assign(new Error(`custom_id ajeno: ${customId}`), { code: "foreign" });
  }
  return { orderId: order.id, captureId: capture.id, amount: paid, customId };
}

/** Verifica la firma de un webhook con la API de PayPal. */
export async function verifyWebhook(headers, event) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId || !paypalConfigured()) return false;
  const h = (k) => headers[k] || headers[k.toLowerCase()];
  const j = await paypal("POST", "/v1/notifications/verify-webhook-signature", {
    auth_algo: h("paypal-auth-algo"),
    cert_url: h("paypal-cert-url"),
    transmission_id: h("paypal-transmission-id"),
    transmission_sig: h("paypal-transmission-sig"),
    transmission_time: h("paypal-transmission-time"),
    webhook_id: webhookId,
    webhook_event: event,
  });
  return j?.verification_status === "SUCCESS";
}

/** Prueba las credenciales (sin exponerlas): para GET /api/paypal/status. */
export async function paypalStatus() {
  const env = (process.env.PAYPAL_ENV || "live").toLowerCase();
  const clientIdStart = (process.env.PAYPAL_CLIENT_ID || "").slice(0, 10) || null;
  if (!paypalConfigured()) return { configured: false, env, clientIdStart, webhookId: Boolean(process.env.PAYPAL_WEBHOOK_ID) };
  try {
    tokenCache = { value: null, exp: 0 };
    await accessToken();
    return { configured: true, credentialsOk: true, env, clientIdStart, webhookId: Boolean(process.env.PAYPAL_WEBHOOK_ID) };
  } catch (e) {
    return { configured: true, credentialsOk: false, error: e.message, env, clientIdStart, webhookId: Boolean(process.env.PAYPAL_WEBHOOK_ID) };
  }
}
