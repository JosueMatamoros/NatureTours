import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth.routes.js";
import bookingsRoutes from "./routes/bookings.routes.js";
import customersRoutes from "./routes/customers.routes.js";
import paymentsRoutes from "./routes/payments.routes.js";
import paypalRoutes from "./routes/paypal.routes.js";
import availabilityRoutes from "./routes/availability.routes.js";
import emailRoutes from "./routes/email.routes.js";
import availabilityBlocksRoutes from "./routes/availability.blocks.routes.js";
import slotOverridesRoutes from "./routes/availability.slot-overrides.routes.js";
import resellersRoutes from "./routes/resellers.routes.js";
import attendanceRoutes from "./routes/attendance.routes.js";
import guidesRoutes from "./routes/guides.routes.js";
import guidePortalRoutes from "./routes/guide-portal.routes.js";
import bookingsManageRoutes from "./routes/bookings.manage.routes.js";
import otaRoutes from "./routes/ota.routes.js";
import specialLinksRoutes from "./routes/special-links.routes.js";
import customPaymentsRoutes from "./routes/custom-payments.routes.js";
import pushRoutes from "./routes/push.routes.js";
import gastosRoutes from "./gastos/routes.js";
import financeRoutes from "./routes/finance.routes.js";
import horsesRoutes from "./routes/horses.routes.js";
import mailRoutes from "./routes/mail.routes.js";
import albumsRoutes from "./routes/albums.routes.js";
import { widgetAuth, widgetToday } from "./controllers/widget.controller.js";
import { migrarGastos } from "./gastos/esquema.js";
import { iniciarAvisosProgramados } from "./gastos/programados.js";
import { pool } from "./db.js";
import { whatsappWebhook } from "./controllers/whatsapp-inbox.controller.js";
import { startAbandonedCheckouts } from "./jobs/abandoned-checkouts.js";
import { startClosePastSlots } from "./jobs/close-past-slots.js";

dotenv.config();

const app = express();
app.set("trust proxy", 1);

app.use(helmet());
app.use(cookieParser());
// Mensajes: lotes de correos desde Gmail y fotos adjuntas (más que los 100 KB por defecto).
app.use("/api/mail", express.json({ limit: "20mb" }));
// WhatsApp (YCloud): cuerpo crudo, la firma se valida sobre los bytes exactos.
app.post("/api/whatsapp/webhook", express.raw({ type: () => true, limit: "1mb" }), whatsappWebhook);
app.use(express.json());

// CORS
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174", // Vite usa este puerto cuando el 5173 está ocupado
  "http://localhost:5175", // fallback cuando 5173/5174 están ocupados
  process.env.FRONTEND_URL,
  // App Mis Gastos (GitHub Pages)
  ...(process.env.GASTOS_FRONTEND_URL || "https://josuematamoros.github.io").split(",").map((s) => s.trim()),
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
}));

app.get("/health", (req, res) => {
  res.json({ ok: true, now: new Date().toISOString() });
});

// Auth
app.use("/api/auth", authRoutes);

// Rutas
app.use("/api/bookings", bookingsRoutes);
app.use("/api/customers", customersRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/paypal", paypalRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/email", emailRoutes);
app.use("/api/availability/blocks", availabilityBlocksRoutes);
app.use("/api/availability/slot-overrides", slotOverridesRoutes);
app.use("/api/resellers", resellersRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/guides", guidesRoutes);
app.use("/api/guide", guidePortalRoutes);
app.use("/api/reservations", bookingsManageRoutes);
app.use("/api/ota", otaRoutes);
app.use("/api/special-links", specialLinksRoutes);
app.use("/api/custom-payments", customPaymentsRoutes);
app.use("/api/push", pushRoutes);
app.use("/api/gastos", gastosRoutes);
app.use("/api/finance", financeRoutes);
app.use("/api/horses", horsesRoutes);
app.use("/api/mail", mailRoutes);
app.use("/api/albums", albumsRoutes);
app.get("/api/widget/today", widgetAuth, widgetToday);

const port = process.env.PORT || 4000;

// Migraciones idempotentes al arranque.
const startupMigrations = [
  // Idioma del tour y observaciones que deja el turista después de pagar (opcionales)
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS tour_language TEXT`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS guest_notes TEXT`,
  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS email_sent BOOLEAN NOT NULL DEFAULT FALSE`,
  // Módulo de asistencia + reservas manuales.
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS arrived BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'web'`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS manual_name TEXT`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS manual_phone TEXT`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS manual_paid NUMERIC(10,2) NOT NULL DEFAULT 0`,
  // Módulo de guías + asignación por horario.
  `CREATE TABLE IF NOT EXISTS guides (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     name text NOT NULL,
     email text NOT NULL UNIQUE,
     phone text,
     active boolean NOT NULL DEFAULT true,
     can_create_manual boolean NOT NULL DEFAULT false,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS slot_guides (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     tour_id integer NOT NULL REFERENCES tours(id),
     tour_date date NOT NULL,
     start_time time NOT NULL,
     guide_id uuid NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now(),
     UNIQUE (tour_id, tour_date, start_time)
   )`,
  // Guía inicial: Josué (sin permiso para crear reservas manuales).
  `INSERT INTO guides (name, email, can_create_manual)
   VALUES ('Josué', '1002matamoros@gmail.com', false)
   ON CONFLICT (email) DO NOTHING`,
  // Confirmación del guía: lo que asigna el admin queda "pending" hasta que el
  // guía diga "Lo hago". Lo anterior (y lo que el guía toma él mismo) = confirmed.
  `ALTER TABLE slot_guides ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'confirmed'`,
  `ALTER TABLE slot_guides ADD COLUMN IF NOT EXISTS confirmed_at timestamptz`,
  // Tours publicados: se ofrecen a varios guías; el primero que lo toma se lo queda.
  `CREATE TABLE IF NOT EXISTS slot_offers (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     tour_id integer NOT NULL REFERENCES tours(id),
     tour_date date NOT NULL,
     start_time time NOT NULL,
     guide_ids uuid[] NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now(),
     taken_by uuid REFERENCES guides(id) ON DELETE SET NULL,
     taken_at timestamptz,
     cancelled_at timestamptz
   )`,
  // Guías que dijeron "No puedo" (para mostrarles la tarjeta en rojo).
  `CREATE TABLE IF NOT EXISTS slot_declines (
     tour_id integer NOT NULL REFERENCES tours(id),
     tour_date date NOT NULL,
     start_time time NOT NULL,
     guide_id uuid NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
     declined_at timestamptz NOT NULL DEFAULT now(),
     PRIMARY KEY (tour_id, tour_date, start_time, guide_id)
   )`,
  `CREATE INDEX IF NOT EXISTS slot_offers_open_idx ON slot_offers (tour_date) WHERE taken_by IS NULL AND cancelled_at IS NULL`,
  // Caballos: ficha (herraduras por casco + descanso), historial y qué caballo
  // salió en cada tour. Casco: mi/md = manos (adelante), pi/pd = patas (atrás).
  `ALTER TABLE guides ADD COLUMN IF NOT EXISTS can_horses boolean NOT NULL DEFAULT false`,
  `ALTER TABLE tours ADD COLUMN IF NOT EXISTS uses_horses boolean`,
  `UPDATE tours SET uses_horses = (name ILIKE '%horse%' OR name ILIKE '%caball%') WHERE uses_horses IS NULL`,
  `CREATE TABLE IF NOT EXISTS horses (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     name text NOT NULL,
     photo text,
     color text,
     notes text,
     active boolean NOT NULL DEFAULT true,
     shoes jsonb NOT NULL DEFAULT '{"mi":false,"md":false,"pi":false,"pd":false}',
     shod_front_at date,
     shod_back_at date,
     rest_until date,
     rest_reason text,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS horse_events (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     horse_id uuid NOT NULL REFERENCES horses(id) ON DELETE CASCADE,
     kind text NOT NULL,
     event_date date NOT NULL DEFAULT CURRENT_DATE,
     hooves text[],
     rest_days integer,
     detail text,
     by_guide uuid REFERENCES guides(id) ON DELETE SET NULL,
     by_name text,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS horse_events_horse_idx ON horse_events (horse_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS tour_horses (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     tour_id integer NOT NULL REFERENCES tours(id),
     tour_date date NOT NULL,
     start_time time NOT NULL,
     seat text NOT NULL,
     role text NOT NULL,
     booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
     guide_id uuid REFERENCES guides(id) ON DELETE SET NULL,
     horse_id uuid NOT NULL REFERENCES horses(id) ON DELETE CASCADE,
     by_name text,
     created_at timestamptz NOT NULL DEFAULT now(),
     UNIQUE (tour_id, tour_date, start_time, seat),
     UNIQUE (tour_date, start_time, horse_id)
   )`,
  `CREATE INDEX IF NOT EXISTS tour_horses_date_idx ON tour_horses (tour_date)`,
  // Historial de notificaciones (la campanita del portal).
  `CREATE TABLE IF NOT EXISTS notifications (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     guide_id uuid NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
     title text NOT NULL,
     body text,
     url text,
     tag text,
     created_at timestamptz NOT NULL DEFAULT now(),
     read_at timestamptz
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS notifications_guide_tag_uq ON notifications (guide_id, tag) WHERE tag IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS notifications_guide_idx ON notifications (guide_id, created_at DESC)`,
  // Pagos abandonados: contacto del cliente antes de pagar + cuándo se avisó.
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS contact_customer_id uuid REFERENCES customers(id) ON DELETE SET NULL`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS abandon_notified_at timestamptz`,
  // Pasar lista: "no llegó" (no-show) y "llegó" puesto solo después del tour.
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS no_show boolean NOT NULL DEFAULT false`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS no_show_at timestamptz`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS no_show_by text`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS arrived_auto boolean NOT NULL DEFAULT false`,
  // Saldo cobrado el día del tour (efectivo / SINPE): quién, cuándo y cuánto.
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cash_collected_at timestamptz`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cash_collected_by text`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cash_collected_amount numeric(10,2)`,
  // Correos al cliente: recordatorio 24 h antes, reseña 24 h después (y "no pedir reseña").
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS review_requested_at timestamptz`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS review_skip boolean NOT NULL DEFAULT false`,
  // Reseña: por defecto NO se pide; el guía/admin la activa por tour en el portal.
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS review_wanted boolean NOT NULL DEFAULT false`,
  // Correo de relevo de la OTA (Viator expmessaging / GYG reply): llega como mensaje en su app.
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ota_email text`,
  // Cambios de reserva de Viator ya aplicados (para no restar/sumar personas dos veces).
  `CREATE TABLE IF NOT EXISTS ota_amendments (
     key text PRIMARY KEY,
     external_ref text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  // Mensajes: correo propio de cada reserva (manual/OTA) y quién usa la bandeja.
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS manual_email text`,
  `ALTER TABLE guides ADD COLUMN IF NOT EXISTS can_mail boolean NOT NULL DEFAULT false`,
  // Bandeja de mensajes: conversaciones por correo con los clientes.
  `CREATE TABLE IF NOT EXISTS mail_threads (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     subject text,
     contact_email text NOT NULL,
     contact_name text,
     booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
     last_at timestamptz NOT NULL DEFAULT now(),
     last_snippet text,
     last_direction text,
     unread integer NOT NULL DEFAULT 0,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS mail_threads_last_idx ON mail_threads (last_at DESC)`,
  // Hilos de Gmail que caen en cada conversación (GYG abre un hilo por mensaje).
  `CREATE TABLE IF NOT EXISTS mail_gmail_threads (
     gmail_thread_id text PRIMARY KEY,
     thread_id uuid NOT NULL REFERENCES mail_threads(id) ON DELETE CASCADE
   )`,
  `CREATE INDEX IF NOT EXISTS mail_threads_email_idx ON mail_threads (lower(contact_email))`,
  `CREATE TABLE IF NOT EXISTS mail_messages (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     thread_id uuid NOT NULL REFERENCES mail_threads(id) ON DELETE CASCADE,
     rfc_id text UNIQUE,
     gmail_id text UNIQUE,
     direction text NOT NULL CHECK (direction IN ('in','out')),
     from_email text, from_name text, to_email text,
     subject text,
     body text NOT NULL DEFAULT '',
     attachments integer NOT NULL DEFAULT 0,
     images jsonb,
     sent_by text,
     sent_at timestamptz NOT NULL DEFAULT now(),
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  // Miniaturas de las fotos enviadas desde la app (para verlas en el chat).
  `ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS images jsonb`,
  // Marca "hay que hacer algo" (mantener presionado en la bandeja); compartida.
  `ALTER TABLE mail_threads ADD COLUMN IF NOT EXISTS flagged boolean NOT NULL DEFAULT false`,
  // Traducción automática de cada mensaje (IA), guardada para no repetirla.
  `ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS translation text`,
  `ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS lang text`,
  // Correos automáticos (recordatorio, reseña, confirmación…): en el chat solo una línea.
  `ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS auto text`,
  `CREATE INDEX IF NOT EXISTS mail_messages_thread_idx ON mail_messages (thread_id, sent_at)`,
  // WhatsApp en la misma bandeja: channel = 'whatsapp' y contact_email = teléfono (+506…).
  `ALTER TABLE mail_threads ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'email'`,
  // Adjuntos de WhatsApp guardados en R2: [{ kind, key, mime, name }].
  `ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS media jsonb`,
  // Reacciones de WhatsApp sobre el mensaje ({ in: "👍", out: "❤️" }), no como mensaje aparte.
  `ALTER TABLE mail_messages ADD COLUMN IF NOT EXISTS reactions jsonb`,
  // Los «Reaccionó 👍» que entraron antes como mensaje (no dicen a qué mensaje eran).
  `DELETE FROM mail_messages WHERE body ~ '^Reaccionó \\S+$' AND media IS NULL
     AND thread_id IN (SELECT id FROM mail_threads WHERE channel = 'whatsapp')`,
  `UPDATE mail_threads t SET last_snippet = (SELECT left(regexp_replace(coalesce(m.body, ''), '\\s+', ' ', 'g'), 160)
       FROM mail_messages m WHERE m.thread_id = t.id AND m.auto IS NULL ORDER BY m.sent_at DESC LIMIT 1)
     WHERE t.channel = 'whatsapp' AND t.last_snippet ~ '^Reaccionó \\S+$'`,
  // Fotos del tour: un álbum por horario (QR en el teléfono del guía); las
  // fotos viven en Cloudflare R2 y se borran a los 3 días.
  // Ajustes del negocio que no van en el código (p. ej. el WiFi de los QR).
  `CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS tour_albums (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     token text NOT NULL UNIQUE,
     tour_id integer NOT NULL,
     tour_date date NOT NULL,
     start_time time NOT NULL,
     expires_at timestamptz NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now(),
     UNIQUE (tour_id, tour_date, start_time)
   )`,
  `CREATE TABLE IF NOT EXISTS album_photos (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     album_id uuid NOT NULL REFERENCES tour_albums(id) ON DELETE CASCADE,
     key text NOT NULL UNIQUE,
     thumb_key text NOT NULL,
     width integer, height integer,
     bytes bigint NOT NULL DEFAULT 0,
     uploaded_by text,
     deleted_at timestamptz,
     deleted_by text,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS album_photos_album_idx ON album_photos (album_id, created_at)`,
  // Fotos que sube solas el iPhone del negocio: entran "por revisar" (pending)
  // hasta que un guía/owner las publique. device_uploads recuerda qué fotos del
  // teléfono ya se procesaron (subidas o descartadas) para no repetirlas.
  `ALTER TABLE album_photos ADD COLUMN IF NOT EXISTS pending boolean NOT NULL DEFAULT false`,
  `ALTER TABLE album_photos ADD COLUMN IF NOT EXISTS flag text`,
  `ALTER TABLE album_photos ADD COLUMN IF NOT EXISTS phash text`,
  `ALTER TABLE album_photos ADD COLUMN IF NOT EXISTS taken_at timestamptz`,
  `CREATE TABLE IF NOT EXISTS device_uploads (
     ref text PRIMARY KEY,
     result text NOT NULL,
     photo_id uuid,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  // Líneas de cada pago semanal de Viator (para revisar qué pagó y qué no).
  `CREATE TABLE IF NOT EXISTS viator_payout_lines (
     pay_date date NOT NULL,
     line_no integer NOT NULL,
     ref text NOT NULL,
     tour_date date,
     amount numeric(10,2) NOT NULL,
     currency text NOT NULL DEFAULT 'USD',
     created_at timestamptz NOT NULL DEFAULT now(),
     PRIMARY KEY (pay_date, line_no)
   )`,
  `CREATE INDEX IF NOT EXISTS viator_payout_lines_ref_idx ON viator_payout_lines (ref)`,
  // Guía que asigna caballos solo en los tours donde está confirmado.
  `ALTER TABLE guides ADD COLUMN IF NOT EXISTS can_assign_horses boolean NOT NULL DEFAULT false`,
  `CREATE INDEX IF NOT EXISTS bookings_abandoned_idx ON bookings (expires_at) WHERE contact_customer_id IS NOT NULL AND abandon_notified_at IS NULL`,
];

(async () => {
  try {
    for (const sql of startupMigrations) {
      await pool.query(sql);
    }
    // Mis Gastos (app aparte): si algo falla aquí, el negocio arranca igual.
    try {
      await migrarGastos();
      iniciarAvisosProgramados(); // agua, luz, alquiler… (avisos 2 días antes y el día)
    } catch (err) {
      console.error("Mis Gastos: migración falló (el resto del backend sigue normal):", err.message);
    }
    app.listen(port, () => console.log(`API running on http://localhost:${port}`));
    // DISABLE_JOBS=1: en local, sin procesos automáticos (correos, cierres).
    if (process.env.DISABLE_JOBS !== "1") {
      startAbandonedCheckouts();
      startClosePastSlots();
    }
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
})();
