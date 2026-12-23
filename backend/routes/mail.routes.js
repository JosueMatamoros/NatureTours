import { Router } from "express";
import {
  mailInbound, listThreads, unreadCount, getThread, replyThread, composeMail,
  linkThread, getContact, updateContact,
  translateThread,
  assistText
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
router.use(authenticateGuide, requireMail);

router.get("/unread", unreadCount);
router.get("/threads", listThreads);
router.get("/threads/:id", getThread);
router.post("/threads/:id/reply", replyThread);
router.patch("/threads/:id", linkThread);
router.post("/compose", composeMail);
router.post("/threads/:id/translate", translateThread);
router.post("/assist", assistText);
router.get("/contact/:bookingId", getContact);
router.patch("/contact/:bookingId", updateContact);

export default router;
