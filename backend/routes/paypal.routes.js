import { Router } from "express";
import { paypalWebhook } from "../controllers/paypal-webhook.controller.js";

const router = Router();

// Lo llama PayPal (sin sesión); la seguridad es la firma del webhook.
router.post("/webhook", paypalWebhook);

export default router;
