import { Router } from "express";
import {
  mailInbound, listThreads, unreadCount, getThread, replyThread, composeMail,
  linkThread, getContact, updateContact,
  translateThread,
  assistText, payLink
} from "../controllers/mail.controller.js";
import { authenticateGuide } from "../middlewares/auth.middleware.js";

const router = Router();

// Entrada desde el Apps Script de Gmail (token propio, sin sesión).
router.post("/inbound", mailInbound);

// Bandeja: solo quien tenga el permiso de mensajes (Josué y Andrés).
function requireMail(req, res, next) {
  if (!req.guide?.canMail) return res.status(403).json({ ok: false, message: "Sin acceso a mensajes" });
  next();
}
// Contacto de una reserva: todos (menos solo lectura) ven llamar/WhatsApp;
// el correo y editar, solo quien tiene mensajes.
router.get("/contact/:bookingId", authenticateGuide, (req, res, next) =>
  (req.guide?.isViewer ? res.status(403).json({ ok: false, message: "Sin acceso" }) : next()), getContact);

// Link de pago del saldo: todos menos solo lectura (solo enviar, no ven la conversación).
router.post("/pay-link", authenticateGuide, (req, res, next) =>
  (req.guide?.isViewer ? res.status(403).json({ ok: false, message: "Sin acceso" }) : next()), payLink);

router.use(authenticateGuide, requireMail);

router.get("/unread", unreadCount);
router.get("/threads", listThreads);
router.get("/threads/:id", getThread);
router.post("/threads/:id/reply", replyThread);
router.patch("/threads/:id", linkThread);
router.post("/compose", composeMail);
router.post("/threads/:id/translate", translateThread);
router.post("/assist", assistText);
router.patch("/contact/:bookingId", updateContact);

export default router;
