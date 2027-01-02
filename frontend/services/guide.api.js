// Portal de guías. Usa token en localStorage + header Authorization (Safari/iOS
// bloquea cookies entre dominios, así que no dependemos de la cookie).
const API_URL = import.meta.env.VITE_API_URL;
if (!API_URL) throw new Error("VITE_API_URL no está definido");

const GUIDE_KEY = "nt_guide_token";
const ADMIN_KEY = "nt_admin_token";

export function getGuideToken() {
  try { return localStorage.getItem(GUIDE_KEY); } catch { return null; }
}
function setTokens(token, adminToken) {
  try {
    if (token) localStorage.setItem(GUIDE_KEY, token);
    // Si el guía es admin, guardamos también el token admin para que el panel
    // (services/api.js) lo mande por header y funcione en el iPhone.
    if (adminToken) localStorage.setItem(ADMIN_KEY, adminToken);
  } catch { /* localStorage no disponible */ }
}
function clearTokens() {
  try {
    localStorage.removeItem(GUIDE_KEY);
    localStorage.removeItem(ADMIN_KEY);
  } catch { /* noop */ }
}

async function guideRequest(path, options = {}) {
  const token = getGuideToken();
  const { headers: optHeaders, ...rest } = options;
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(optHeaders || {}),
    },
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) throw new Error(data?.message || "Request failed");
  return data;
}

export async function guideLogin(cedula, password) {
  const data = await guideRequest("/api/guide/login", {
    method: "POST",
    body: JSON.stringify({ cedula, password }),
  });
  setTokens(data?.token, data?.adminToken);
  return data;
}

export async function guideLogout() {
  // Dar de baja las notificaciones de este teléfono antes de cerrar sesión.
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    const sub = await reg?.pushManager?.getSubscription?.();
    if (sub) {
      await guideRequest("/api/push/unsubscribe", {
        method: "POST",
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } catch { /* sin soporte de push */ }
  try { await guideRequest("/api/guide/logout", { method: "POST" }); } finally { clearTokens(); }
}

// ─── Notificaciones push (app instalada) ────────────────────────────────────
export function getPushPublicKey() {
  return guideRequest("/api/push/public-key");
}

export function savePushSubscription(subscription) {
  return guideRequest("/api/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ subscription }),
  });
}

export function guideMe() {
  return guideRequest("/api/guide/me");
}

export function getGuideMyDay(date) {
  if (!date) throw new Error("date requerido (YYYY-MM-DD)");
  return guideRequest(`/api/guide/my-day?date=${date}`);
}

export function getGuideMyDays() {
  return guideRequest("/api/guide/my-days");
}

export function guideSetNoShow(bookingId, noShow) {
  if (!bookingId) throw new Error("bookingId requerido");
  return guideRequest(`/api/guide/attendance/${bookingId}`, {
    method: "PATCH",
    body: JSON.stringify({ noShow }),
  });
}

export function guideSetReview(ids, want) {
  return guideRequest(`/api/guide/review`, {
    method: "PATCH",
    body: JSON.stringify({ ids, want }),
  });
}

export function guideSetCollected(bookingId, collected) {
  if (!bookingId) throw new Error("bookingId requerido");
  return guideRequest(`/api/guide/attendance/${bookingId}`, {
    method: "PATCH",
    body: JSON.stringify({ collected }),
  });
}

export function guideSetArrived(bookingId, arrived) {
  if (!bookingId) throw new Error("bookingId requerido");
  return guideRequest(`/api/guide/attendance/${bookingId}`, {
    method: "PATCH",
    body: JSON.stringify({ arrived }),
  });
}

// Solo supervisores: lista de guías y asignación por slot.
export function getGuideAllGuides() {
  return guideRequest("/api/guide/all-guides");
}

export function assignGuideSlot({ tourId, tourDate, startTime, guideId, assigned }) {
  return guideRequest("/api/guide/assign", {
    method: "PUT",
    body: JSON.stringify({ tourId, tourDate, startTime, guideId, assigned }),
  });
}

// ─── Confirmar tours / tours publicados ─────────────────────────────────────
export function getGuideOffers() {
  return guideRequest("/api/guide/offers");
}

export function takeGuideOffer(id) {
  return guideRequest(`/api/guide/offers/${id}/take`, { method: "POST" });
}

// "Lo hago" (accept=true) o "No puedo" (accept=false) a un tour asignado.
export function replyGuideAssignment({ tourId, tourDate, startTime, accept }) {
  return guideRequest("/api/guide/reply", {
    method: "POST",
    body: JSON.stringify({ tourId, tourDate, startTime, accept }),
  });
}

// Supervisores: publicar / cancelar publicación.
export function publishSlotOffer({ tourId, tourDate, startTime, guideIds }) {
  return guideRequest("/api/guide/offers", {
    method: "POST",
    body: JSON.stringify({ tourId, tourDate, startTime, guideIds }),
  });
}

export function cancelSlotOffer(id) {
  return guideRequest(`/api/guide/offers/${id}`, { method: "DELETE" });
}

// ─── Historial de notificaciones (campanita) ────────────────────────────────
export function getNotificationHistory() {
  return guideRequest("/api/push/history");
}

export function markNotificationsRead(id) {
  return guideRequest("/api/push/history/read", {
    method: "POST",
    body: JSON.stringify(id ? { id } : {}),
  });
}

export function guideSearch(q) {
  return guideRequest(`/api/guide/search?q=${encodeURIComponent(q)}`);
}

// ─── Mensajes (bandeja de correo con clientes; solo con permiso) ─────────────
export const mailUnread = () => guideRequest("/api/mail/unread");
export const mailThreads = (q = "") => guideRequest(`/api/mail/threads?q=${encodeURIComponent(q)}`);
export const mailThread = (id) => guideRequest(`/api/mail/threads/${id}`);
export const mailReply = (id, body, images = [], audio = null) =>
  guideRequest(`/api/mail/threads/${id}/reply`, { method: "POST", body: JSON.stringify({ body, images, ...(audio ? { audio } : {}) }) });
export const mailCompose = (payload) =>
  guideRequest("/api/mail/compose", { method: "POST", body: JSON.stringify(payload) });
export const mailMarkDone = (id, done = true) =>
  guideRequest(`/api/mail/threads/${id}`, { method: "PATCH", body: JSON.stringify({ done }) });
export const mailFlag = (id, flagged) =>
  guideRequest(`/api/mail/threads/${id}`, { method: "PATCH", body: JSON.stringify({ flagged }) });
export const mailTranslate = (id) => guideRequest(`/api/mail/threads/${id}/translate`, { method: "POST" });
export const mailAssist = (text, threadId) =>
  guideRequest("/api/mail/assist", { method: "POST", body: JSON.stringify({ text, threadId: threadId || null }) });
// Link para pagar el saldo (send=true lo manda por correo y queda en Mensajes).
export const payLink = (bookingId, withFee, send = false, lang) =>
  guideRequest("/api/mail/pay-link", { method: "POST", body: JSON.stringify({ bookingId, withFee, send, ...(lang ? { lang } : {}) }) });
export const mailContact = (bookingId) => guideRequest(`/api/mail/contact/${bookingId}`);
export const mailSaveContact = (bookingId, payload) =>
  guideRequest(`/api/mail/contact/${bookingId}`, { method: "PATCH", body: JSON.stringify(payload) });

// Fotos del tour (álbum por horario).
// QR del negocio (Google, Tripadvisor, GYG, Instagram, WiFi) para enseñar al cliente.
export const guideQrCodes = () => guideRequest("/api/guide/qr-codes");
export const albumForSlot = (tourId, date, time) =>
  guideRequest("/api/albums/slot", { method: "POST", body: JSON.stringify({ tourId, date, time }) });
export const albumPending = (token) => guideRequest(`/api/albums/${token}/pending`);
export const albumReview = (token, publish, discard) =>
  guideRequest(`/api/albums/${token}/review`, { method: "POST", body: JSON.stringify({ publish, discard }) });
export const albumRestore = (token) => guideRequest(`/api/albums/${token}/restore`, { method: "POST" });
