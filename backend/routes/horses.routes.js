import { Router } from "express";
import {
  horsesMe, listHorses, createHorse, updateHorse, addHorseEvent, horseHistory,
  horsesDay, assignHorse, horsesDays, horsesStats,
} from "../controllers/horses.controller.js";
import { authenticateHorses, requireFullHorses } from "../middlewares/auth.middleware.js";

const router = Router();
router.use(authenticateHorses);

router.get("/me", horsesMe);
router.get("/day", horsesDay);
router.put("/day/assign", assignHorse);
// Lo demás es del panel de Caballos (no para quien solo asigna en sus tours).
router.get("/days", requireFullHorses, horsesDays);
router.get("/stats", requireFullHorses, horsesStats);
router.get("/", requireFullHorses, listHorses);
router.post("/", requireFullHorses, createHorse);
router.patch("/:id", requireFullHorses, updateHorse);
router.get("/:id/events", requireFullHorses, horseHistory);
router.post("/:id/events", requireFullHorses, addHorseEvent);

export default router;
