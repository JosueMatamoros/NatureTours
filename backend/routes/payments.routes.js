import { Router } from "express";
import { createPayment, getPaymentById, getAllPayments, updatePaymentPreferences } from "../controllers/payments.controller.js";

const router = Router();

router.post("/", createPayment);
router.get("/:id", getPaymentById);
router.patch("/:id/preferences", updatePaymentPreferences);
router.get("/", getAllPayments);

export default router;
