// src/controllers/guides.controller.js
//
// Módulo de guías: CRUD de guías + asignación de UN guía por horario
// (tour + fecha + hora). El login de guías y su vista limitada son una fase
// posterior; por ahora el email queda guardado como identificador y
// can_create_manual define si a futuro podrán crear reservas manuales.
import { pool } from "../db.js";
import { setSlotGuide, publishOffer, cancelOffer, openOffersForDate, offerSchema } from "../utils/slot-assign.js";
import { z } from "zod";
import { DateTime } from "luxon";
import { todayYmdInBusinessZone } from "../utils/businessTime.js";
import { hashPassword } from "../utils/password.js";

const guideIdSchema = z.object({ id: z.string().uuid() });

const guideBodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(30).nullable().optional().or(z.literal("")),
  cedula: z.string().trim().max(30).nullable().optional().or(z.literal("")),
  password: z.string().max(200).optional().or(z.literal("")),
  canCreateManual: z.boolean().optional(),
  isAdmin: z.boolean().optional(),
  isSupervisor: z.boolean().optional(),
  isGuide: z.boolean().optional(),
  isViewer: z.boolean().optional(), // solo lectura (ve el día, no marca ni asigna)
  canHorses: z.boolean().optional(), // encargado de caballos (herraduras, salud, asignar caballos)
  canAssignHorses: z.boolean().optional(), // asigna caballos solo en sus tours
});

const updateGuideSchema = guideBodySchema.partial().extend({
  active: z.boolean().optional(),
});

const assignmentDateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date debe ser YYYY-MM-DD"),
});

const assignSchema = z.object({
  tourId: z.number().int().positive(),
  tourDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  guideId: z.string().uuid(),
  assigned: z.boolean().default(true), // true = agregar guía, false = quitarlo
});

function mapGuide(r) {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    active: r.active,
    canCreateManual: r.can_create_manual,
    cedula: r.cedula,
    isAdmin: r.is_admin,
    isSupervisor: r.is_supervisor,
    isGuide: r.is_guide,
    isViewer: r.is_viewer,
    canHorses: r.can_horses,
    canAssignHorses: r.can_assign_horses,
    hasPassword: r.has_password,
    createdAt: r.created_at,
  };
}

const RETURN_COLS = `id, name, email, phone, active, can_create_manual,
  cedula, is_admin, is_supervisor, is_guide, is_viewer, can_horses, can_assign_horses, (password_hash IS NOT NULL) AS has_password, created_at`;

// GET /api/guides
export async function getAllGuides(_req, res) {
  try {
    const q = await pool.query(
      `SELECT ${RETURN_COLS}
       FROM guides
       WHERE NOT is_viewer -- el perfil de solo lectura (Eraida) no se lista
       ORDER BY active DESC, name ASC`,
    );
    return res.json({ ok: true, guides: q.rows.map(mapGuide) });
  } catch (err) {
    console.error("getAllGuides error:", err);
    return res.status(500).json({ ok: false, message: "Error listando guías" });
  }
}

// POST /api/guides
export async function createGuide(req, res) {
  const parsed = guideBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  const { name, email, phone, cedula, password, canCreateManual, isAdmin, isSupervisor, isGuide, isViewer, canHorses, canAssignHorses } = parsed.data;
  const passwordHash = password && password.trim() ? hashPassword(password) : null;
  try {
    const q = await pool.query(
      `INSERT INTO guides (name, email, phone, cedula, password_hash, can_create_manual, is_admin, is_supervisor, is_guide, is_viewer, can_horses, can_assign_horses)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING ${RETURN_COLS}`,
      [
        name, email.toLowerCase(), phone || null,
        cedula && cedula.trim() ? cedula.trim() : null,
        passwordHash, Boolean(canCreateManual), Boolean(isAdmin), Boolean(isSupervisor),
        isGuide === undefined ? true : Boolean(isGuide),
        Boolean(isViewer),
        Boolean(canHorses),
        Boolean(canAssignHorses),
      ],
    );
    return res.status(201).json({ ok: true, guide: mapGuide(q.rows[0]) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ ok: false, message: "Ya existe un guía con ese email o cédula" });
    }
    console.error("createGuide error:", err);
    return res.status(500).json({ ok: false, message: "Error creando guía" });
  }
}

// PATCH /api/guides/:id
export async function updateGuide(req, res) {
  const idParsed = guideIdSchema.safeParse(req.params);
  if (!idParsed.success) {
    return res.status(400).json({ ok: false, message: "Id inválido" });
  }
  const parsed = updateGuideSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  const { name, email, phone, cedula, password, active, canCreateManual, isAdmin, isSupervisor, isGuide, isViewer, canHorses, canAssignHorses } = parsed.data;
  // Evitar auto-bloqueo: un admin no puede desactivarse ni quitarse el rol admin.
  if (req.user?.guideId && req.user.guideId === idParsed.data.id && (active === false || isAdmin === false)) {
    return res.status(400).json({
      ok: false,
      message: "No podés desactivarte ni quitarte el rol de admin a vos mismo.",
    });
  }
  // Contraseña en blanco = no la cambia; con valor = la reemplaza (hasheada).
  const passwordHash = password && password.trim() ? hashPassword(password) : null;
  try {
    const q = await pool.query(
      `UPDATE guides
       SET name = COALESCE($2::text, name),
           email = COALESCE($3::text, email),
           phone = COALESCE($4::text, phone),
           cedula = COALESCE($5::text, cedula),
           active = COALESCE($6::boolean, active),
           can_create_manual = COALESCE($7::boolean, can_create_manual),
           is_admin = COALESCE($8::boolean, is_admin),
           is_supervisor = COALESCE($9::boolean, is_supervisor),
           is_guide = COALESCE($11::boolean, is_guide),
           is_viewer = COALESCE($12::boolean, is_viewer),
           can_horses = COALESCE($13::boolean, can_horses),
           can_assign_horses = COALESCE($14::boolean, can_assign_horses),
           password_hash = COALESCE($10::text, password_hash)
       WHERE id = $1
       RETURNING ${RETURN_COLS}`,
      [
        idParsed.data.id,
        name ?? null,
        email ? email.toLowerCase() : null,
        phone === "" ? null : phone ?? null,
        cedula && cedula.trim() ? cedula.trim() : null,
        active ?? null,
        canCreateManual ?? null,
        isAdmin ?? null,
        isSupervisor ?? null,
        passwordHash,
        isGuide ?? null,
        isViewer ?? null,
        canHorses ?? null,
        canAssignHorses ?? null,
      ],
    );
    if (q.rowCount === 0) {
      return res.status(404).json({ ok: false, message: "Guía no encontrado" });
    }
    return res.json({ ok: true, guide: mapGuide(q.rows[0]) });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({ ok: false, message: "Ya existe un guía con ese email o cédula" });
    }
    console.error("updateGuide error:", err);
    return res.status(500).json({ ok: false, message: "Error actualizando guía" });
  }
}

// DELETE /api/guides/:id — borra el guía y sus asignaciones (cascade).
export async function deleteGuide(req, res) {
  const idParsed = guideIdSchema.safeParse(req.params);
  if (!idParsed.success) {
    return res.status(400).json({ ok: false, message: "Id inválido" });
  }
  if (req.user?.guideId && req.user.guideId === idParsed.data.id) {
    return res.status(400).json({ ok: false, message: "No podés eliminar tu propio usuario." });
  }
  try {
    const q = await pool.query(`DELETE FROM guides WHERE id = $1 RETURNING id`, [idParsed.data.id]);
    if (q.rowCount === 0) {
      return res.status(404).json({ ok: false, message: "Guía no encontrado" });
    }
    return res.json({ ok: true, deleted: true });
  } catch (err) {
    console.error("deleteGuide error:", err);
    return res.status(500).json({ ok: false, message: "Error eliminando guía" });
  }
}

// GET /api/guides/assignments?date=YYYY-MM-DD
// Asignaciones de guía por horario para un día (para pintarlas en Asistencia).
export async function getAssignments(req, res) {
  const parsed = assignmentDateSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  try {
    const q = await pool.query(
      `SELECT sg.tour_id,
              to_char(sg.tour_date,'YYYY-MM-DD') AS tour_date,
              to_char(sg.start_time,'HH24:MI')   AS start_time,
              sg.guide_id,
              sg.status,
              g.name  AS guide_name,
              g.active AS guide_active
       FROM slot_guides sg
       JOIN guides g ON g.id = sg.guide_id
       WHERE sg.tour_date = $1::date`,
      [parsed.data.date],
    );
    return res.json({
      ok: true,
      date: parsed.data.date,
      assignments: q.rows.map((r) => ({
        tourId: r.tour_id,
        tourDate: r.tour_date,
        startTime: r.start_time,
        guideId: r.guide_id,
        guideName: r.guide_name,
        guideActive: r.guide_active,
        status: r.status,
      })),
      offers: await openOffersForDate(parsed.data.date),
    });
  } catch (err) {
    console.error("getAssignments error:", err);
    return res.status(500).json({ ok: false, message: "Error obteniendo asignaciones" });
  }
}

// PUT /api/guides/assignments — agrega o quita UN guía de un horario.
// Varios guías pueden compartir el mismo horario (índice único de 4 columnas).
export async function assignGuide(req, res) {
  const parsed = assignSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  const { tourId, tourDate, startTime, guideId, assigned } = parsed.data;
  try {
    // Asignado directo = queda "pendiente" (gris) hasta que el guía confirme.
    const { status } = await setSlotGuide({ tourId, tourDate, startTime, guideId, assigned });
    return res.json({ ok: true, guideId, assigned, status });
  } catch (err) {
    if (err.code === "23503") {
      return res.status(400).json({ ok: false, message: "Guía o tour inválido" });
    }
    console.error("assignGuide error:", err);
    return res.status(500).json({ ok: false, message: "Error asignando guía" });
  }
}

// POST /api/guides/offers — publica un horario a varios guías (el primero que lo toma).
export async function publishSlotOffer(req, res) {
  const parsed = offerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, message: "Datos inválidos" });
  try {
    const r = await publishOffer(parsed.data);
    return res.json({ ok: true, id: r.id });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ ok: false, message: err.message });
    console.error("publishSlotOffer error:", err);
    return res.status(500).json({ ok: false, message: "Error publicando el tour" });
  }
}

// DELETE /api/guides/offers/:id — cancela una publicación que nadie ha tomado.
export async function cancelSlotOffer(req, res) {
  try {
    await cancelOffer(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ ok: false, message: err.message });
    if (err.code === "22P02") return res.status(400).json({ ok: false, message: "Id inválido" });
    console.error("cancelSlotOffer error:", err);
    return res.status(500).json({ ok: false, message: "Error cancelando" });
  }
}

// GET /api/guides/stats?from=YYYY-MM-DD&to=YYYY-MM-DD
// Cuántos tours hizo cada guía y qué días (como "Datos" de Caballos). Solo
// cuentan los tours con gente: al menos una reserva vigente en ese horario
// (los no-show cuentan; si la cancelaron o la movieron y quedó vacío, no).
export async function guidesStats(req, res) {
  const ymdRe = /^\d{4}-\d{2}-\d{2}$/;
  const { from, to } = req.query;
  if (!ymdRe.test(from || "") || !ymdRe.test(to || "") || from > to) {
    return res.status(400).json({ ok: false, message: "Rango inválido" });
  }
  const today = todayYmdInBusinessZone();
  const WORKED = `sg.status = 'confirmed' AND EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.tour_id = sg.tour_id AND b.tour_date = sg.tour_date AND b.start_time = sg.start_time
        AND b.status = 'paid')`;
  try {
    const [gq, wq, rq] = await Promise.all([
      pool.query(`SELECT id, name, active FROM guides WHERE is_guide IS NOT FALSE AND NOT COALESCE(is_viewer, false) ORDER BY lower(name)`),
      pool.query(
        `SELECT sg.guide_id, to_char(sg.tour_date,'YYYY-MM-DD') AS date, to_char(sg.start_time,'HH24:MI') AS time, t.name AS tour
         FROM slot_guides sg JOIN tours t ON t.id = sg.tour_id
         WHERE sg.tour_date BETWEEN $1::date AND LEAST($2::date, $3::date) AND ${WORKED}
         ORDER BY sg.tour_date, sg.start_time`,
        [from, to, today],
      ),
      pool.query(
        `SELECT sg.guide_id, array_agg(DISTINCT to_char(sg.tour_date,'YYYY-MM-DD')) AS dates
         FROM slot_guides sg
         WHERE sg.tour_date BETWEEN ($1::date - 180) AND $1::date AND ${WORKED}
         GROUP BY sg.guide_id`,
        [today],
      ),
    ]);
    const work = {};
    for (const r of wq.rows) (work[r.guide_id] ||= []).push({ date: r.date, time: r.time, tour: r.tour });
    const recent = Object.fromEntries(rq.rows.map((r) => [r.guide_id, new Set(r.dates)]));
    const shift = (s, n) => DateTime.fromISO(s).plus({ days: n }).toISODate();
    const guides = gq.rows.map((g) => {
      const days = recent[g.id] || new Set();
      const last = [...days].sort().pop() || null;
      let streak = 0;
      let d = days.has(today) ? today : shift(today, -1);
      while (days.has(d)) { streak += 1; d = shift(d, -1); }
      const daysOff = last ? Math.max(Math.round(DateTime.fromISO(today).diff(DateTime.fromISO(last), "days").days) - 1, 0) : null;
      return { id: g.id, name: g.name, active: g.active, work: work[g.id] || [], streak, lastWorked: last, daysOff };
    });
    return res.json({ ok: true, today, from, to, guides });
  } catch (err) {
    console.error("guidesStats error:", err);
    return res.status(500).json({ ok: false, message: "Error cargando estadísticas" });
  }
}
