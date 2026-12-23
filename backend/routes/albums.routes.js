import { Router } from "express";
import {
  openSlotAlbum, restorePhotos, getAlbum, createUploads, savePhotos, deletePhoto,
} from "../controllers/albums.controller.js";
import { authenticateGuide } from "../middlewares/auth.middleware.js";

const router = Router();

// Página pública del álbum (entra quien tiene el link / QR).
router.get("/public/:token", getAlbum);
router.post("/public/:token/uploads", createUploads);
router.post("/public/:token/photos", savePhotos);
router.delete("/public/:token/photos/:id", deletePhoto);

// Portal: guías y admins (no el perfil de solo lectura).
const staff = (req, res, next) => (req.guide?.isViewer ? res.status(403).json({ ok: false, message: "Sin acceso" }) : next());
router.post("/slot", authenticateGuide, staff, openSlotAlbum);
router.post("/:token/restore", authenticateGuide, staff, restorePhotos);

export default router;
