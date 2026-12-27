// Portal de guías: login propio (cédula + contraseña) y vista limitada a los
// horarios que el guía tiene asignados (slot_guides). Un guía NUNCA ve reservas
// de horarios que no son suyos.
import jwt from "jsonwebtoken";
import { pool } from "../db.js";
import { markAttendance, markCollected, markSchema } from "../utils/attendance-mark.js";
import { computeBalanceDue } from "../utils/balance.js";
import { setSlotGuide, publishOffer, cancelOffer, openOffersForDate, openOffersForGuide, takeOffer, replyAssignment, declinesForGuide, slotSchema, offerSchema } from "../utils/slot-assign.js";
import { computeRevenue } from "../utils/revenue.js";
import { verifyPassword } from "../utils/password.js";
import { z } from "zod";

const round2 = (n) => Math.round(Number(n) * 100) / 100;

const loginSchema = z.object({
  cedula: z.string().trim().min(3).max(30),
  password: z.string().min(1).max(200),
});

const daySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date debe ser YYYY-MM-DD"),
});


const assignSchema = z.object({
  tourId: z.number().int().positive(),
  tourDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  guideId: z.string().uuid(),
  assigned: z.boolean().default(true),
});

// Adjunta a cada slot los guías asignados ese día (id + nombre).
async function attachSlotGuides(slots, date) {
  if (!slots.length) return slots;
  const q = await pool.query(
    `SELECT sg.tour_id, to_char(sg.start_time,'HH24:MI') AS st, sg.guide_id, g.name, sg.status
     FROM slot_guides sg JOIN guides g ON g.id = sg.guide_id
     WHERE sg.tour_date = $1::date`,
    [date],
  );
  const byKey = new Map();
  for (const r of q.rows) {
    const key = `${r.tour_id}|${r.st}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ id: r.guide_id, name: r.name, status: r.status });
  }
  const offers = await openOffersForDate(date);
  for (const s of slots) {
    s.guides = byKey.get(`${s.tourId}|${s.startTime}`) || [];
    s.offer = offers.find((o) => o.tourId === s.tourId && o.startTime === s.startTime) || null;
  }
  return slots;
}

// Estado del guía en cada horario: confirmed / pending / declined / null.
// Fotos del iPhone por revisar en cada horario (para el aviso en la tarjeta).
async function attachPendingPhotos(slots, date) {
  const r = await pool.query(
    `SELECT a.tour_id, to_char(a.start_time,'HH24:MI') AS t,
            count(p.id) FILTER (WHERE p.pending)::int AS n,
            count(p.id) FILTER (WHERE NOT p.pending)::int AS pub
     FROM tour_albums a JOIN album_photos p ON p.album_id = a.id AND p.deleted_at IS NULL
     WHERE a.tour_date = $1::date GROUP BY 1, 2`,
    [date],
  );
  const m = new Map(r.rows.map((x) => [`${x.tour_id}|${x.t}`, x]));
  for (const s of slots) {
    const x = m.get(`${s.tourId}|${String(s.startTime).slice(0, 5)}`);
    s.pendingPhotos = x?.n || 0;
    s.photos = x?.pub || 0;
  }
}

async function markMyStatus(slots, guideId, date) {
  const declined = await declinesForGuide(guideId, date);
  const declinedKeys = new Set(declined.map((d) => `${d.tourId}|${d.startTime}`));
  for (const s of slots) {
    const own = (s.guides || []).find((g) => g.id === guideId);
    s.myStatus = own ? own.status : declinedKeys.has(`${s.tourId}|${s.startTime}`) ? "declined" : null;
  }
  return declined.filter((d) => !slots.some((s) => s.tourId === d.tourId && s.startTime === d.startTime));
}

function sessionCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 días (app instalada)
    path: "/",
  };
}


function mapReservation(row) {
  const balanceDue = computeBalanceDue(row);
  return {
    id: row.id,
    externalRef: row.external_ref,
    adults: Number(row.adults),
    children: Number(row.children),
    babies: Number(row.babies),
    guests: Number(row.guests),
    source: row.source,
    arrived: Boolean(row.arrived),
    arrivedAuto: Boolean(row.arrived_auto),
    noShow: Boolean(row.no_show),
    reviewWanted: Boolean(row.review_wanted),
    reviewSent: Boolean(row.review_requested_at),
    canReview: Boolean(row.can_review),
    // Se puede pedir/cambiar solo en tours de hoy o de ayer; los viejos se ven fijos.
    reviewOpen: Boolean(row.review_open),
    started: Boolean(row.started),
    isDay: Boolean(row.is_day),
    // OTA: no está pagada hasta que llega el recibo (Viator; GYG paga por mes).
    otaPaid: Number(row.ota_paid_amount || 0) > 0,
    collected: row.cash_collected_at
      ? { by: row.cash_collected_by, amount: Number(row.cash_collected_amount || 0) }
      : null,
    balanceDue,
    owes: balanceDue > 0,
    // Idioma del tour (null = inglés) y observaciones del turista
    tourLanguage: row.tour_language || null,
    guestNotes: row.guest_notes || null,
    customer: {
      // Web usa customers; manual y OTAs (gyg/viator) usan manual_*.
      name: row.source === "web" ? row.customer_name : row.manual_name,
      phone: row.source === "web" ? row.customer_phone : row.manual_phone,
    },
  };
}

// Cédula corta (x-xxx-xxx, 7 dígitos) → formato completo de 9 dígitos
// (x-0xxx-0xxx). Ej: "2448088" → "204480088". Algunas personas la escriben
// sin los ceros, así que el login acepta las dos formas.
function expandShortCedula(digits) {
  if (!/^\d{7}$/.test(digits)) return null;
  return `${digits[0]}0${digits.slice(1, 4)}0${digits.slice(4, 7)}`;
}

// Rol de solo lectura: la sesión no vence (≈10 años); igual se revalida en
// cada request que siga activo, así desactivarlo corta el acceso.
const VIEWER_SESSION = "3650d";
const VIEWER_COOKIE_MS = 3650 * 24 * 60 * 60 * 1000;

// POST /api/guide/login  { cedula, password }
export async function guideLogin(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, message: "Cédula y contraseña requeridas" });
  }
  const cedula = parsed.data.cedula.replace(/\D/g, "");
  const { password } = parsed.data;
  try {
    const candidates = [cedula, expandShortCedula(cedula)].filter(Boolean);
    const q = await pool.query(
      `SELECT id, name, cedula, password_hash, active, is_admin, is_supervisor, is_viewer, can_mail
       FROM guides WHERE cedula = ANY($1::text[])
       ORDER BY (cedula = $2) DESC LIMIT 1`,
      [candidates, cedula],
    );
    const guide = q.rows[0];
    if (!guide || !guide.active || !verifyPassword(password, guide.password_hash)) {
      return res.status(401).json({ ok: false, message: "Cédula o contraseña incorrecta" });
    }

    // Solo lectura: nunca admin ni supervisor, aunque la fila diga otra cosa.
    const isViewer = Boolean(guide.is_viewer);
    const isAdmin = !isViewer && Boolean(guide.is_admin);
    const isSupervisor = !isViewer && Boolean(guide.is_supervisor);
    const token = jwt.sign(
      { guideId: guide.id, role: "guide", name: guide.name, isAdmin, isSupervisor, isViewer },
      process.env.JWT_SECRET,
      { expiresIn: isViewer ? VIEWER_SESSION : "30d" },
    );
    res.cookie(
      "guide_token",
      token,
      isViewer ? { ...sessionCookieOptions(), maxAge: VIEWER_COOKIE_MS } : sessionCookieOptions(),
    );

    // Si el guía es admin, el mismo login le abre el panel: emitimos también el
    // token de admin que consume el AdminGuard (cookie + body para localStorage).
    let adminToken;
    if (isAdmin) {
      adminToken = jwt.sign(
        { username: guide.name, role: "admin", guideId: guide.id },
        process.env.JWT_SECRET,
        { expiresIn: "30d" },
      );
      res.cookie("admin_token", adminToken, sessionCookieOptions());
    }

    // token/adminToken también en el body: en iPhone la cookie cross-site se
    // bloquea, así que el front los guarda en localStorage y los manda por header.
    return res.json({
      ok: true,
      token,
      adminToken: adminToken ?? null,
      guide: { id: guide.id, name: guide.name, isAdmin, isSupervisor, isViewer, canMail: !isViewer && Boolean(guide.can_mail) },
    });
  } catch (err) {
    console.error("guideLogin error:", err);
    return res.status(500).json({ ok: false, message: "Error al iniciar sesión" });
  }
}

// POST /api/guide/logout — cierra la sesión de guía y, si tenía, la de admin.
export async function guideLogout(req, res) {
  const isProd = process.env.NODE_ENV === "production";
  const clear = { path: "/", sameSite: isProd ? "none" : "lax", secure: isProd };
  res.clearCookie("guide_token", clear);
  res.clearCookie("admin_token", clear);
  return res.json({ ok: true });
}

// GET /api/guide/me
export async function guideMe(req, res) {
  return res.json({
    ok: true,
    guide: {
      id: req.guide.guideId,
      name: req.guide.name,
      isAdmin: Boolean(req.guide.isAdmin),
      isSupervisor: Boolean(req.guide.isSupervisor),
      isViewer: Boolean(req.guide.isViewer),
      isGuide: Boolean(req.guide.isGuide),
      canHorses: Boolean(req.guide.canHorses),
      canAssignHorses: Boolean(req.guide.canAssignHorses),
      canMail: Boolean(req.guide.canMail),
    },
  });
}

// Un supervisor que también es guía puede ver la app "como guía" (?asGuide=1).
function seesAll(req) {
  if (req.query?.asGuide === "1" && req.guide.isGuide) return false;
  return req.guide.isSupervisor || req.guide.isViewer;
}

// GET /api/guide/my-day?date=YYYY-MM-DD
// Horarios asignados a este guía ese día + sus reservas. Slots sin reservas
// también aparecen (el guía sabe que le toca aunque no haya nadie aún).
export async function guideMyDay(req, res) {
  const parsed = daySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  const guideId = req.guide.guideId;
  const date = parsed.data.date;

  try {
    // Supervisor: ve TODOS los horarios/tours del día (no solo los asignados),
    // para ayudar a pasar lista en cualquier grupo.
    if (seesAll(req)) {
      const q = await pool.query(
        `SELECT
           b.id, b.tour_id, t.name AS tour_name,
           to_char(b.start_time,'HH24:MI') AS start_time,
           b.adults, b.children, b.babies, b.guests,
           b.subtotal, b.deposit_amount, b.source, b.ota_net,
           b.arrived, b.arrived_auto, b.no_show, (b.tour_date + b.start_time) <= (now() AT TIME ZONE 'America/Costa_Rica') AS started, b.tour_date <= (now() AT TIME ZONE 'America/Costa_Rica')::date AS is_day, (SELECT sum(v.amount) FROM viator_payout_lines v WHERE v.ref = b.external_ref) AS ota_paid_amount, b.external_ref, b.manual_name, b.manual_phone, b.tour_language, b.guest_notes, b.manual_paid, b.paid_override, b.cash_collected_at, b.cash_collected_by, b.cash_collected_amount, b.review_wanted, b.review_requested_at, (b.source = 'web' OR b.ota_email IS NOT NULL) AS can_review, (b.tour_date BETWEEN (now() AT TIME ZONE 'America/Costa_Rica')::date - 1 AND (now() AT TIME ZONE 'America/Costa_Rica')::date) AS review_open,
           pay.mode AS pay_mode, pay.amount AS pay_amount,
           c.name AS customer_name, c.phone AS customer_phone
         FROM bookings b
         JOIN tours t ON t.id = b.tour_id
         LEFT JOIN LATERAL (
           SELECT p.mode, p.amount, p.customer_id
           FROM payments p
           WHERE p.booking_id = b.id AND p.status = 'completed'
           ORDER BY p.created_at DESC LIMIT 1
         ) pay ON true
         LEFT JOIN customers c ON c.id = pay.customer_id
         WHERE b.tour_date = $1::date
           AND b.status <> 'cancelled'
           AND (b.source <> 'web' OR pay.mode IS NOT NULL)
         ORDER BY b.start_time, t.name, b.created_at`,
        [date],
      );
      const bySlotSup = new Map();
      for (const row of q.rows) {
        const key = `${row.tour_id}|${row.start_time}`;
        if (!bySlotSup.has(key)) {
          bySlotSup.set(key, {
            tourId: row.tour_id,
            tourName: row.tour_name,
            startTime: row.start_time,
            reservations: [],
          });
        }
        bySlotSup.get(key).reservations.push(mapReservation(row));
      }
      const supSlots = [...bySlotSup.values()].map((s) => ({
        ...s,
        totalGuests: s.reservations.reduce((sum, r) => sum + r.guests, 0),
      }));
      await attachSlotGuides(supSlots, date);
      await attachPendingPhotos(supSlots, date);
      await markMyStatus(supSlots, guideId, date);
      // El dinero del día SOLO lo ven supervisores (ni guías ni solo lectura).
      const revenue = req.guide.isSupervisor ? computeRevenue(q.rows) : undefined;
      return res.json({ ok: true, date, slots: supSlots, supervisor: true, revenue });
    }

    const slotsQ = await pool.query(
      `SELECT sg.tour_id,
              t.name AS tour_name,
              to_char(sg.start_time,'HH24:MI') AS start_time,
              sg.status
       FROM slot_guides sg
       JOIN tours t ON t.id = sg.tour_id
       WHERE sg.guide_id = $1 AND sg.tour_date = $2::date
       ORDER BY sg.start_time`,
      [guideId, date],
    );

    const bookingsQ = await pool.query(
      `SELECT
         b.id, b.tour_id,
         to_char(b.start_time,'HH24:MI') AS start_time,
         b.adults, b.children, b.babies, b.guests,
         b.subtotal, b.deposit_amount, b.source,
         b.arrived, b.arrived_auto, b.no_show, (b.tour_date + b.start_time) <= (now() AT TIME ZONE 'America/Costa_Rica') AS started, b.tour_date <= (now() AT TIME ZONE 'America/Costa_Rica')::date AS is_day, (SELECT sum(v.amount) FROM viator_payout_lines v WHERE v.ref = b.external_ref) AS ota_paid_amount, b.external_ref, b.manual_name, b.manual_phone, b.tour_language, b.guest_notes, b.manual_paid, b.paid_override, b.cash_collected_at, b.cash_collected_by, b.cash_collected_amount, b.review_wanted, b.review_requested_at, (b.source = 'web' OR b.ota_email IS NOT NULL) AS can_review, (b.tour_date BETWEEN (now() AT TIME ZONE 'America/Costa_Rica')::date - 1 AND (now() AT TIME ZONE 'America/Costa_Rica')::date) AS review_open,
         pay.mode AS pay_mode, pay.amount AS pay_amount,
         c.name AS customer_name, c.phone AS customer_phone
       FROM bookings b
       JOIN slot_guides sg
         ON sg.tour_id = b.tour_id
        AND sg.tour_date = b.tour_date
        AND sg.start_time = b.start_time
        AND sg.guide_id = $1
        AND sg.status = 'confirmed' -- sin confirmar no ve clientes
       LEFT JOIN LATERAL (
         SELECT p.mode, p.amount, p.customer_id
         FROM payments p
         WHERE p.booking_id = b.id AND p.status = 'completed'
         ORDER BY p.created_at DESC LIMIT 1
       ) pay ON true
       LEFT JOIN customers c ON c.id = pay.customer_id
       WHERE b.tour_date = $2::date
         AND b.status <> 'cancelled'
         AND (b.source <> 'web' OR pay.mode IS NOT NULL)
       ORDER BY b.start_time, b.created_at`,
      [guideId, date],
    );

    const bySlot = new Map();
    for (const s of slotsQ.rows) {
      const key = `${s.tour_id}|${s.start_time}`;
      bySlot.set(key, {
        tourId: s.tour_id,
        tourName: s.tour_name,
        startTime: s.start_time,
        reservations: [],
      });
    }
    for (const row of bookingsQ.rows) {
      const key = `${row.tour_id}|${row.start_time}`;
      const slot = bySlot.get(key);
      if (slot) slot.reservations.push(mapReservation(row));
    }

    const pendingKeys = new Set(slotsQ.rows.filter((r) => r.status !== "confirmed").map((r) => `${r.tour_id}|${r.start_time}`));
    const slots = [...bySlot.values()].map((s) => ({
      ...s,
      // Sin confirmar: ni clientes ni cuántos vienen.
      totalGuests: pendingKeys.has(`${s.tourId}|${s.startTime}`) ? null : s.reservations.reduce((sum, r) => sum + r.guests, 0),
    }));
    await attachSlotGuides(slots, date);
    await attachPendingPhotos(slots, date);
    const extra = await markMyStatus(slots, guideId, date);
    for (const d of extra) slots.push({ ...d, reservations: [], totalGuests: null, guides: [], offer: null, myStatus: "declined" });
    slots.sort((a, b) => a.startTime.localeCompare(b.startTime));

    return res.json({ ok: true, date, slots });
  } catch (err) {
    console.error("guideMyDay error:", err);
    return res.status(500).json({ ok: false, message: "Error obteniendo el día" });
  }
}

// PATCH /api/guide/attendance/:bookingId  { arrived }
// El guía "pasa lista". Solo puede marcar reservas de un horario que tiene
// asignado; escribe el mismo bookings.arrived que ve el admin en Asistencia.
export async function guideSetArrived(req, res) {
  const parsed = markSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  if (req.guide.isViewer) {
    return res.status(403).json({ ok: false, message: "Perfil de solo lectura" });
  }
  try {
    // El supervisor puede marcar cualquier reserva; el guía solo las de sus horarios.
    const args = {
      bookingId: req.params.bookingId,
      ...parsed.data,
      by: req.guide.name,
      guideId: req.guide.isSupervisor ? null : req.guide.guideId,
    };
    const r = parsed.data.collected !== undefined ? await markCollected(args) : await markAttendance(args);
    return res.json({ ok: true, ...r });
  } catch (err) {
    return sendError(res, err, "guideSetArrived", "Error marcando asistencia");
  }
}

// PATCH /api/guide/review  { ids: [uuid], want: boolean }
// Por defecto NO se pide reseña. El guía la activa para su tour (por si se le
// olvidó mostrar el QR); el supervisor en cualquiera.
export async function guideSetReview(req, res) {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x) => typeof x === "string").slice(0, 200) : [];
  const want = req.body?.want;
  if (!ids.length || typeof want !== "boolean") return res.status(400).json({ ok: false, message: "Mandá ids y want" });
  if (req.guide.isViewer) return res.status(403).json({ ok: false, message: "Perfil de solo lectura" });
  try {
    const guideId = req.guide.isSupervisor ? null : req.guide.guideId;
    const r = await pool.query(
      `UPDATE bookings b SET review_wanted = $2, updated_at = now()
        WHERE b.id = ANY($1::uuid[]) AND (b.source = 'web' OR b.ota_email IS NOT NULL)
          -- Solo tours de hoy o de ayer (no futuros).
          AND b.tour_date BETWEEN (now() AT TIME ZONE 'America/Costa_Rica')::date - 1 AND (now() AT TIME ZONE 'America/Costa_Rica')::date
          AND ($3::uuid IS NULL OR EXISTS (
            SELECT 1 FROM slot_guides sg WHERE sg.guide_id = $3 AND sg.tour_id = b.tour_id
              AND sg.tour_date = b.tour_date AND sg.start_time = b.start_time))`,
      [ids, want, guideId],
    );
    return res.json({ ok: true, updated: r.rowCount });
  } catch (err) {
    return sendError(res, err, "guideSetReview", "Error guardando");
  }
}

// GET /api/guide/my-days — próximos días (desde hoy) con al menos un horario
// asignado a este guía. Sirve para navegar y marcar los días con trabajo.
export async function guideMyDays(req, res) {
  const guideId = req.guide.guideId;
  try {
    // Supervisor: días con reservas de cualquier tour. Guía: sus días asignados.
    const q = seesAll(req)
      ? await pool.query(
          `SELECT to_char(b.tour_date,'YYYY-MM-DD') AS date, COUNT(*)::int AS slots
           FROM bookings b
           LEFT JOIN LATERAL (
             SELECT p.mode FROM payments p
             WHERE p.booking_id = b.id AND p.status = 'completed' LIMIT 1
           ) pay ON true
           WHERE b.status <> 'cancelled'
             AND (b.source <> 'web' OR pay.mode IS NOT NULL)
           GROUP BY b.tour_date
           ORDER BY b.tour_date`,
        )
      : await pool.query(
          `SELECT to_char(tour_date,'YYYY-MM-DD') AS date, COUNT(*)::int AS slots
           FROM slot_guides
           WHERE guide_id = $1
           GROUP BY tour_date
           ORDER BY tour_date`,
          [guideId],
        );
    // Días con tours publicados que este guía puede tomar (otro color en el calendario).
    const offerDays = req.guide.isViewer ? [] : [...new Set((await openOffersForGuide(guideId)).map((o) => o.tourDate))];
    return res.json({ ok: true, days: q.rows, offerDays });
  } catch (err) {
    console.error("guideMyDays error:", err);
    return res.status(500).json({ ok: false, message: "Error obteniendo días" });
  }
}

// GET /api/guide/all-guides — lista de guías activos (solo supervisor), para
// el selector de asignación por slot.
export async function guideAllGuides(req, res) {
  if (!req.guide.isSupervisor) {
    return res.status(403).json({ ok: false, message: "Solo supervisores" });
  }
  try {
    // Solo guías asignables (no los que son solo supervisor, como Mario).
    const q = await pool.query(`SELECT id, name FROM guides WHERE active = true AND is_guide = true ORDER BY name`);
    return res.json({ ok: true, guides: q.rows });
  } catch (err) {
    console.error("guideAllGuides error:", err);
    return res.status(500).json({ ok: false, message: "Error listando guías" });
  }
}

// PUT /api/guide/assign — asigna/quita UN guía de un slot (solo supervisor).
export async function guideAssignSlot(req, res) {
  if (!req.guide.isSupervisor) {
    return res.status(403).json({ ok: false, message: "Solo supervisores" });
  }
  const parsed = assignSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: parsed.error.flatten() });
  }
  const { tourId, tourDate, startTime, guideId, assigned } = parsed.data;
  try {
    const { status } = await setSlotGuide({ tourId, tourDate, startTime, guideId, assigned, byGuideId: req.guide.guideId });
    return res.json({ ok: true, guideId, assigned, status });
  } catch (err) {
    if (err.code === "23503") return res.status(400).json({ ok: false, message: "Guía o tour inválido" });
    console.error("guideAssignSlot error:", err);
    return res.status(500).json({ ok: false, message: "Error asignando guía" });
  }
}

// ─── Confirmar / publicar ────────────────────────────────────────────────────
function sendError(res, err, label, fallback) {
  if (err.status) return res.status(err.status).json({ ok: false, message: err.message });
  if (err.code === "22P02") return res.status(400).json({ ok: false, message: "Id inválido" });
  console.error(`${label} error:`, err);
  return res.status(500).json({ ok: false, message: fallback });
}

// GET /api/guide/offers — tours publicados que este guía puede tomar.
export async function guideOffers(req, res) {
  try {
    return res.json({ ok: true, offers: await openOffersForGuide(req.guide.guideId) });
  } catch (err) {
    return sendError(res, err, "guideOffers", "Error cargando tours disponibles");
  }
}

// POST /api/guide/offers/:id/take — el primero que lo toma se lo queda.
export async function guideTakeOffer(req, res) {
  try {
    const slot = await takeOffer(req.params.id, req.guide.guideId);
    return res.json({ ok: true, ...slot });
  } catch (err) {
    return sendError(res, err, "guideTakeOffer", "No se pudo apartar el tour");
  }
}

// POST /api/guide/reply { tourId, tourDate, startTime, accept } — "Lo hago" / "No puedo".
export async function guideReply(req, res) {
  const parsed = slotSchema.extend({ accept: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, message: "Datos inválidos" });
  try {
    await replyAssignment({ ...parsed.data, guideId: req.guide.guideId });
    return res.json({ ok: true });
  } catch (err) {
    return sendError(res, err, "guideReply", "No se pudo guardar");
  }
}

// POST /api/guide/offers — publicar (solo supervisores).
export async function guidePublishOffer(req, res) {
  if (!req.guide.isSupervisor) return res.status(403).json({ ok: false, message: "Solo supervisores" });
  const parsed = offerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, message: "Datos inválidos" });
  try {
    return res.json({ ok: true, ...(await publishOffer(parsed.data)) });
  } catch (err) {
    return sendError(res, err, "guidePublishOffer", "Error publicando el tour");
  }
}

// DELETE /api/guide/offers/:id — cancelar publicación (solo supervisores).
export async function guideCancelOffer(req, res) {
  if (!req.guide.isSupervisor) return res.status(403).json({ ok: false, message: "Solo supervisores" });
  try {
    await cancelOffer(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return sendError(res, err, "guideCancelOffer", "Error cancelando");
  }
}

// GET /api/guide/search?q=texto — busca reservas.
// Dueños (ven todos los tours): por nombre o parte del código, todas las fechas
// (primero de hoy en adelante). Guías: solo con el código EXACTO (BR-…, GYG… o
// el id) y de hoy en adelante, para que no anden revisando reservas ajenas.
export async function guideSearch(req, res) {
  const owner = seesAll(req);
  const q = String(req.query?.q || "").trim().slice(0, 60);
  if (q.length < 2) return res.json({ ok: true, results: [] });
  try {
    const r = await pool.query(
      `SELECT b.id, to_char(b.tour_date,'YYYY-MM-DD') AS date, to_char(b.start_time,'HH24:MI') AS time,
              b.source, b.external_ref, b.adults + b.children AS pax, b.status,
              COALESCE(NULLIF(b.manual_name,''), c.name) AS name
         FROM bookings b
         LEFT JOIN LATERAL (
           SELECT p.mode, p.customer_id FROM payments p
            WHERE p.booking_id = b.id AND p.status = 'completed'
            ORDER BY p.created_at DESC LIMIT 1
         ) pay ON true
         LEFT JOIN customers c ON c.id = pay.customer_id
        WHERE (b.source <> 'web' OR pay.mode IS NOT NULL)
          AND (CASE WHEN $2 THEN
                 COALESCE(NULLIF(b.manual_name,''), c.name) ILIKE '%' || $1 || '%'
                 OR b.external_ref ILIKE '%' || $1 || '%'
                 OR b.id::text ILIKE $1 || '%'
               ELSE
                 (upper(b.external_ref) = upper($3) OR b.id::text = lower($3))
                 AND b.tour_date >= (now() AT TIME ZONE 'America/Costa_Rica')::date
               END)
        ORDER BY (b.tour_date < (now() AT TIME ZONE 'America/Costa_Rica')::date), 
                 abs(b.tour_date - (now() AT TIME ZONE 'America/Costa_Rica')::date)
        LIMIT 20`,
      [q.replace(/[%_\\]/g, "\\$&"), owner, q.replace(/^#/, "")],
    );
    return res.json({ ok: true, owner, results: r.rows.map((x) => ({
      id: x.id, date: x.date, time: x.time, source: x.source, externalRef: x.external_ref,
      pax: Number(x.pax), name: x.name, cancelled: x.status === "cancelled",
    })) });
  } catch (err) {
    return sendError(res, err, "guideSearch", "Error buscando");
  }
}


// GET /api/guide/qr-codes → QR del negocio para que el guía los enseñe.
// El WiFi sale de app_settings (no va en el código público de la página).
const BUSINESS_QRS = [
  { id: "google", title: "Google", subtitle: "Leave us a review", data: "https://g.page/r/CaxFzX1u8nXfEBM/review" },
  { id: "tripadvisor", title: "Tripadvisor", subtitle: "Review us", data: "https://www.tripadvisor.com/UserReviewEdit-g17484635-d34402371-Horseback_Riding_Adventure_in_La_Fortuna_with_River_Crossings-La_Fortuna_La_Fortuna_de_Sa.html" },
  { id: "gyg", title: "GetYourGuide", subtitle: "Leave a review", data: "https://www.getyourguide.com/scan-review-qr?activity_id=1246580&utm_medium=offline&utm_source=qr_code&utm_campaign=supplier_review_qrcode&utm_content=1246580" },
  { id: "instagram", title: "Instagram", subtitle: "@nature_tours_la_fortuna", data: "https://www.instagram.com/nature_tours_la_fortuna/" },
];
export async function guideQrCodes(req, res) {
  if (req.guide?.isViewer) return res.status(403).json({ ok: false, message: "Sin acceso" });
  try {
    const r = await pool.query(`SELECT key, value FROM app_settings WHERE key IN ('wifi_ssid', 'wifi_password')`);
    const kv = Object.fromEntries(r.rows.map((x) => [x.key, x.value]));
    const esc = (v) => String(v).replace(/([\\;,:"])/g, "\\$1");
    const list = [...BUSINESS_QRS];
    if (kv.wifi_ssid) {
      list.push({ id: "wifi", title: "WiFi", subtitle: kv.wifi_ssid,
        data: `WIFI:S:${esc(kv.wifi_ssid)};T:WPA;P:${esc(kv.wifi_password || "")};;` });
    }
    return res.json({ ok: true, codes: list });
  } catch (err) {
    return sendError(res, err, "guideQrCodes", "No se pudieron cargar los QR");
  }
}
