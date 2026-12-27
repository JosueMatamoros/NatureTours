// Widget "Hoy" del iPhone del owner (app Scriptable). Solo lectura, con su
// propia clave (en app_settings va el hash: key = "widget_key_hash").
// Reusa el día del portal en modo supervisor, así los números son los mismos.
import crypto from "node:crypto";
import { pool } from "../db.js";
import { guideMyDay } from "./guide-portal.controller.js";

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

export async function widgetAuth(req, res, next) {
  try {
    const key = String(req.get("x-widget-key") || "");
    const r = await pool.query(`SELECT value FROM app_settings WHERE key = 'widget_key_hash'`);
    const want = r.rows[0]?.value;
    if (key.length < 20 || !want || !crypto.timingSafeEqual(sha(key), Buffer.from(want, "hex"))) {
      return res.status(401).json({ ok: false, message: "Clave incorrecta" });
    }
    return next();
  } catch (err) {
    console.error("widgetAuth error:", err);
    return res.status(500).json({ ok: false });
  }
}

// GET /api/widget/today → { date, slots: [{ time, tour, pax, arrived, noShow, guide, pendingPhotos, photos }], revenue, totals }
export async function widgetToday(req, res) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
  let day = null;
  const fake = {
    query: { date },
    guide: { guideId: null, isSupervisor: true, isViewer: false, isGuide: false, isAdmin: true },
  };
  const cap = { status() { return this; }, json(d) { day = d; return this; } };
  await guideMyDay(fake, cap);
  if (!day?.ok) return res.status(500).json({ ok: false, message: "No se pudo leer el día" });
  // Fotos ya publicadas por horario (las por revisar vienen en s.pendingPhotos).
  const pub = await pool.query(
    `SELECT a.tour_id, to_char(a.start_time,'HH24:MI') AS t, count(p.id)::int AS n
     FROM tour_albums a JOIN album_photos p ON p.album_id = a.id AND NOT p.pending AND p.deleted_at IS NULL
     WHERE a.tour_date = $1::date GROUP BY 1, 2`,
    [date],
  );
  const pubBy = new Map(pub.rows.map((x) => [`${x.tour_id}|${x.t}`, x.n]));
  const slots = (day.slots || []).map((s) => {
    const live = s.reservations.filter((r) => !r.noShow);
    return {
      time: s.startTime,
      tour: s.tourName,
      pax: live.reduce((n, r) => n + r.guests, 0),
      arrived: live.filter((r) => r.arrived).reduce((n, r) => n + r.guests, 0),
      noShow: s.reservations.filter((r) => r.noShow).reduce((n, r) => n + r.guests, 0),
      guide: (s.guides || []).map((g) => g.name).join(", ") || null,
      pendingPhotos: s.pendingPhotos || 0,
      photos: pubBy.get(`${s.tourId}|${s.startTime}`) || 0,
    };
  });
  return res.json({
    ok: true,
    date,
    slots,
    revenue: day.revenue?.total ?? null,
    totals: {
      pax: slots.reduce((n, s) => n + s.pax, 0),
      arrived: slots.reduce((n, s) => n + s.arrived, 0),
      pendingPhotos: slots.reduce((n, s) => n + s.pendingPhotos, 0),
      photos: slots.reduce((n, s) => n + s.photos, 0),
    },
  });
}
