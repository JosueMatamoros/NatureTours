import express, { Router } from "express";
import {
  openSlotAlbum, restorePhotos, getAlbum, createUploads, savePhotos, deletePhoto,
} from "../controllers/albums.controller.js";
import { authenticateGuide } from "../middlewares/auth.middleware.js";
import { deviceAuth, deviceKnown, deviceSummary, devicePhoto, pendingPhotos, reviewPhotos } from "../controllers/device-photos.controller.js";

const router = Router();

// iPhone del negocio (atajo): sube las fotos del día con su clave.
router.get("/device/known", deviceAuth, deviceKnown);
router.get("/device/summary", deviceAuth, deviceSummary);
router.post("/device/photo", deviceAuth, express.raw({ type: () => true, limit: "40mb" }), devicePhoto);

// Página pública del álbum (entra quien tiene el link / QR).
router.get("/public/:token", getAlbum);
router.post("/public/:token/uploads", createUploads);
router.post("/public/:token/photos", savePhotos);
router.delete("/public/:token/photos/:id", deletePhoto);

// Portal: guías y admins (no el perfil de solo lectura).
const staff = (req, res, next) => (req.guide?.isViewer ? res.status(403).json({ ok: false, message: "Sin acceso" }) : next());
router.post("/slot", authenticateGuide, staff, openSlotAlbum);
router.post("/:token/restore", authenticateGuide, staff, restorePhotos);
router.get("/:token/pending", authenticateGuide, staff, pendingPhotos);
router.post("/:token/review", authenticateGuide, staff, reviewPhotos);

export default router;
