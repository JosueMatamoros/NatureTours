import { Router } from "express";
import { paypalWebhook } from "../controllers/paypal-webhook.controller.js";
import { paypalStatus } from "../utils/paypal.js";

const router = Router();

// Lo llama PayPal (sin sesión); la seguridad es la firma del webhook.
router.post("/webhook", paypalWebhook);

// Revisa si las credenciales de Render sirven (no muestra secretos).
router.get("/status", async (_req, res) => res.json(await paypalStatus()));

export default router;
