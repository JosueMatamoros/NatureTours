// Mis Gastos — app personal de gastos (PWA aparte) que vive en este backend.
// Todo está en su propio esquema de Postgres (por defecto "gastos") para no
// mezclarse con las tablas del negocio. Solo se enlaza a public.guides y
// public.tours de forma opcional.
import { pool } from "../db.js";

export const S = process.env.GASTOS_SCHEMA || "gastos";
if (!/^[a-z_][a-z0-9_]*$/.test(S)) throw new Error("GASTOS_SCHEMA inválido");

// Categorías con las que arranca cada usuario. `clave` no cambia aunque se
// renombre la categoría: así las palabras clave siguen funcionando.
export const CATEGORIAS_PERSONALES = [
  ["Supermercado", "ShoppingCart", "#8FB573"],
  ["Comida y restaurantes", "UtensilsCrossed", "#E0A458"],
  ["Transporte", "Car", "#6FA8C9"],
  ["Servicios", "Lightbulb", "#CDBB5E"],
  ["Vivienda", "House", "#B98668"],
  ["Salud", "Pill", "#DE7F72"],
  ["Suscripciones", "Tv", "#8E9DDB"],
  ["Salidas", "HeartHandshake", "#C98BB9"],
  ["Otros", "Shapes", "#9AA396"],
];

// Zonas donde se gastó (solo para supermercado, comida y salidas). Ver zonas.js.
// "viaje" y "ninguna" se marcan para que no cuenten en la comparación.
export const ZONAS = ["pueblo", "ciudad", "viaje", "ninguna"];
export const CLAVES_CON_ZONA = ["Supermercado", "Comida y restaurantes", "Salidas"];

export const CATEGORIAS_GRUPO = [
  ["Comida y restaurantes", "UtensilsCrossed", "#E0A458"],
  ["Transporte", "Car", "#6FA8C9"],
  ["Compras y equipo", "Wrench", "#B98668"],
  ["Servicios", "Lightbulb", "#CDBB5E"],
  ["Otros", "Shapes", "#9AA396"],
];

export async function migrarGastos() {
  const sql = [
    `CREATE SCHEMA IF NOT EXISTS ${S}`,
    `CREATE TABLE IF NOT EXISTS ${S}.usuarios (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       nombre text NOT NULL,
       cedula text UNIQUE,
       password_hash text,
       correo text UNIQUE,                 -- Gmail del que se leen los avisos del banco
       lee_correo boolean NOT NULL DEFAULT false,
       guide_id uuid REFERENCES public.guides(id) ON DELETE SET NULL,
       activacion_hash text,               -- código de un solo uso para crear la contraseña
       activacion_expira timestamptz,
       intentos integer NOT NULL DEFAULT 0,
       bloqueado_hasta timestamptz,
       sesiones_desde timestamptz NOT NULL DEFAULT now(),  -- tokens anteriores quedan inválidos
       creado timestamptz NOT NULL DEFAULT now()
     )`,
    `CREATE TABLE IF NOT EXISTS ${S}.grupos (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       nombre text NOT NULL,
       icono text NOT NULL DEFAULT 'Users',
       color text NOT NULL DEFAULT '#8FB573',
       tour_id integer REFERENCES public.tours(id) ON DELETE SET NULL,
       creado_por uuid REFERENCES ${S}.usuarios(id) ON DELETE SET NULL,
       creado timestamptz NOT NULL DEFAULT now()
     )`,
    `CREATE TABLE IF NOT EXISTS ${S}.grupo_miembros (
       grupo_id uuid NOT NULL REFERENCES ${S}.grupos(id) ON DELETE CASCADE,
       usuario_id uuid NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       unido timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (grupo_id, usuario_id)
     )`,
    `CREATE TABLE IF NOT EXISTS ${S}.categorias (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       usuario_id uuid REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       grupo_id uuid REFERENCES ${S}.grupos(id) ON DELETE CASCADE,
       nombre text NOT NULL,
       icono text NOT NULL,
       color text NOT NULL,
       clave text,
       orden integer NOT NULL DEFAULT 0,
       CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL))
     )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS categorias_nombre_uq
       ON ${S}.categorias (coalesce(usuario_id, grupo_id), lower(nombre))`,
    `CREATE TABLE IF NOT EXISTS ${S}.movimientos (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       usuario_id uuid NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,  -- quién lo pagó / agregó
       grupo_id uuid REFERENCES ${S}.grupos(id) ON DELETE SET NULL,              -- null = personal
       origen text NOT NULL DEFAULT 'manual' CHECK (origen IN ('correo', 'manual')),
       ref_externa text,                    -- referencia del banco (evita duplicados)
       fecha timestamptz NOT NULL,
       banco text,
       tipo text,
       comercio text NOT NULL,
       texto_categoria text,
       monto numeric(14,2) NOT NULL CHECK (monto >= 0),
       moneda text NOT NULL DEFAULT 'CRC',
       monto_original numeric(14,2),
       categoria_id uuid REFERENCES ${S}.categorias(id) ON DELETE SET NULL,
       manual boolean NOT NULL DEFAULT false,   -- la categoría la eligió una persona
       eliminado boolean NOT NULL DEFAULT false,
       nota text,
       creado timestamptz NOT NULL DEFAULT now(),
       UNIQUE (usuario_id, ref_externa)
     )`,
    `ALTER TABLE ${S}.usuarios ADD COLUMN IF NOT EXISTS solo_grupos boolean NOT NULL DEFAULT false`, // sin personal ni crear grupos
    `ALTER TABLE ${S}.usuarios ADD COLUMN IF NOT EXISTS ver_ingresos boolean NOT NULL DEFAULT false`, // cuenta "solo grupos" que igual ve los ingresos del negocio
    `CREATE INDEX IF NOT EXISTS movimientos_usuario_fecha ON ${S}.movimientos (usuario_id, fecha)`,
    `CREATE INDEX IF NOT EXISTS movimientos_grupo_fecha ON ${S}.movimientos (grupo_id, fecha) WHERE grupo_id IS NOT NULL`,
    `CREATE TABLE IF NOT EXISTS ${S}.reglas (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       usuario_id uuid REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       grupo_id uuid REFERENCES ${S}.grupos(id) ON DELETE CASCADE,
       clave text NOT NULL,                 -- comercio normalizado
       categoria_id uuid NOT NULL REFERENCES ${S}.categorias(id) ON DELETE CASCADE,
       CHECK ((usuario_id IS NULL) <> (grupo_id IS NULL))
     )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS reglas_clave_uq ON ${S}.reglas (coalesce(usuario_id, grupo_id), clave)`,
    `CREATE TABLE IF NOT EXISTS ${S}.push (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       usuario_id uuid NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       endpoint text NOT NULL UNIQUE,
       p256dh text NOT NULL,
       auth text NOT NULL,
       user_agent text,
       creado timestamptz NOT NULL DEFAULT now(),
       ultimo_ok timestamptz
     )`,
    // Pago de guías por tour: lee public.slot_guides (solo lectura, sin FK para no tocar el negocio)
    `ALTER TABLE ${S}.grupos ADD COLUMN IF NOT EXISTS pagos_guias boolean NOT NULL DEFAULT false`,
    `CREATE TABLE IF NOT EXISTS ${S}.pagos_guia (
       slot_id uuid NOT NULL,               -- public.slot_guides.id
       grupo_id uuid NOT NULL REFERENCES ${S}.grupos(id) ON DELETE CASCADE,
       movimiento_id uuid REFERENCES ${S}.movimientos(id) ON DELETE SET NULL,
       no_aplica boolean NOT NULL DEFAULT false,
       actualizado_por uuid REFERENCES ${S}.usuarios(id) ON DELETE SET NULL,
       actualizado timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (grupo_id, slot_id)
     )`,
    // El turno del pago (para pasarlo al guía final si cambian la asignación)
    `ALTER TABLE ${S}.pagos_guia ADD COLUMN IF NOT EXISTS tour_id integer`,
    `ALTER TABLE ${S}.pagos_guia ADD COLUMN IF NOT EXISTS tour_date date`,
    `ALTER TABLE ${S}.pagos_guia ADD COLUMN IF NOT EXISTS start_time time`,
    `UPDATE ${S}.pagos_guia p SET tour_id = sg.tour_id, tour_date = sg.tour_date, start_time = sg.start_time
     FROM public.slot_guides sg WHERE sg.id = p.slot_id AND p.tour_id IS NULL`,
    // Gastos que pagó la empresa (caja chica) en vez de una persona
    `ALTER TABLE ${S}.movimientos ADD COLUMN IF NOT EXISTS caja boolean NOT NULL DEFAULT false`,
    // Tipo de cambio del dólar (BCCR, compra) por mes: el último que se guardó en el mes queda como el del cierre.
    `CREATE TABLE IF NOT EXISTS ${S}.tipo_cambio (
       mes text PRIMARY KEY,
       valor numeric(10,2) NOT NULL,
       fecha date NOT NULL,
       actualizado timestamptz NOT NULL DEFAULT now()
     )`,
    // Zona del gasto (chachagua / ciudad / viaje / ninguna)
    `ALTER TABLE ${S}.movimientos ADD COLUMN IF NOT EXISTS zona text`,
    `ALTER TABLE ${S}.movimientos ADD COLUMN IF NOT EXISTS comercio_banco text`, // nombre original del banco si se renombró
    // Lo que otros me deben de un gasto que pagué yo (no cuenta como gasto mío)
    `CREATE TABLE IF NOT EXISTS ${S}.cobros (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       movimiento_id uuid NOT NULL REFERENCES ${S}.movimientos(id) ON DELETE CASCADE,
       persona text NOT NULL,
       monto numeric(14,2) NOT NULL CHECK (monto > 0),
       pagado boolean NOT NULL DEFAULT false,
       pagado_en timestamptz,
       creado timestamptz NOT NULL DEFAULT now()
     )`,
    `CREATE INDEX IF NOT EXISTS cobros_mov ON ${S}.cobros (movimiento_id)`,
    `UPDATE ${S}.movimientos SET zona = 'pueblo' WHERE zona = 'chachagua'`,
    // Dónde queda cada comercio (Google Places o corregido a mano), para no buscarlo cada vez
    `CREATE TABLE IF NOT EXISTS ${S}.lugares (
       usuario_id uuid NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       comercio text NOT NULL,
       zona text,
       lat double precision,
       lng double precision,
       nombre_google text,
       manual boolean NOT NULL DEFAULT false,
       actualizado timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (usuario_id, comercio)
     )`,
    // Categoría "Salidas" para quien ya tiene categorías personales
    `INSERT INTO ${S}.categorias (usuario_id, nombre, icono, color, clave, orden)
     SELECT u.id, 'Salidas', 'HeartHandshake', '#C98BB9', 'Salidas', 8
     FROM ${S}.usuarios u
     WHERE NOT u.solo_grupos AND EXISTS (SELECT 1 FROM ${S}.categorias c WHERE c.usuario_id = u.id)
     ON CONFLICT DO NOTHING`,
    // Entretenimiento se juntó con Salidas: sus gastos y reglas pasan a Salidas
    // (o se renombra si esa persona no tiene Salidas). Ícono de Salidas: pareja.
    `UPDATE ${S}.movimientos m SET categoria_id = s.id
     FROM ${S}.categorias e JOIN ${S}.categorias s ON s.usuario_id = e.usuario_id AND s.clave = 'Salidas'
     WHERE e.clave = 'Entretenimiento' AND e.usuario_id IS NOT NULL AND m.categoria_id = e.id`,
    `UPDATE ${S}.reglas r SET categoria_id = s.id
     FROM ${S}.categorias e JOIN ${S}.categorias s ON s.usuario_id = e.usuario_id AND s.clave = 'Salidas'
     WHERE e.clave = 'Entretenimiento' AND e.usuario_id IS NOT NULL AND r.categoria_id = e.id`,
    `DELETE FROM ${S}.categorias e WHERE e.clave = 'Entretenimiento' AND e.usuario_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM ${S}.categorias s WHERE s.usuario_id = e.usuario_id AND s.clave = 'Salidas')`,
    `UPDATE ${S}.categorias SET nombre = 'Salidas', clave = 'Salidas', icono = 'HeartHandshake', color = '#C98BB9'
     WHERE clave = 'Entretenimiento' AND usuario_id IS NOT NULL`,
    `UPDATE ${S}.categorias SET icono = 'HeartHandshake' WHERE clave = 'Salidas' AND icono = 'PartyPopper'`,
    // Cómo se reparte una categoría en las cuentas del grupo: { usuario_id: porcentaje }.
    // null = partes iguales entre todos los miembros.
    `ALTER TABLE ${S}.categorias ADD COLUMN IF NOT EXISTS reparto jsonb`,
    // Grupos que llevan cuentas de fin de mes (quién le paga a quién)
    `ALTER TABLE ${S}.grupos ADD COLUMN IF NOT EXISTS liquidacion boolean NOT NULL DEFAULT false`,
    // Pagos que se repiten cada mes (servicios con monto variable o fijos como el alquiler)
    `CREATE TABLE IF NOT EXISTS ${S}.programados (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       grupo_id uuid NOT NULL REFERENCES ${S}.grupos(id) ON DELETE CASCADE,
       nombre text NOT NULL,
       icono text NOT NULL DEFAULT 'Receipt',
       tipo text NOT NULL CHECK (tipo IN ('servicio', 'fijo')),
       monto numeric(12,2),                -- solo los fijos
       dia smallint CHECK (dia BETWEEN 1 AND 31), -- día del mes en que vence (31 = último día); null = sin fecha
       numero_servicio text,
       adelantado boolean NOT NULL DEFAULT false, -- se paga por adelantado el mes siguiente (ej. alquiler)
       categoria_id uuid REFERENCES ${S}.categorias(id) ON DELETE SET NULL,
       orden integer NOT NULL DEFAULT 0,
       activo boolean NOT NULL DEFAULT true,
       creado timestamptz NOT NULL DEFAULT now()
     )`,
    // Pago de una sola vez: vence en esta fecha exacta y no se repite (null = cada mes)
    `ALTER TABLE ${S}.programados ADD COLUMN IF NOT EXISTS fecha date`,
    `CREATE TABLE IF NOT EXISTS ${S}.programados_pagos (
       programado_id uuid NOT NULL REFERENCES ${S}.programados(id) ON DELETE CASCADE,
       periodo text NOT NULL,              -- YYYY-MM
       movimiento_id uuid REFERENCES ${S}.movimientos(id) ON DELETE SET NULL,
       creado timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (programado_id, periodo)
     )`,
    // Deudas entre miembros de un grupo ("Gadyr me debe ₡5,000"): se pagan cuando sea, aparte de las cuentas del mes
    `CREATE TABLE IF NOT EXISTS ${S}.deudas (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       grupo_id uuid NOT NULL REFERENCES ${S}.grupos(id) ON DELETE CASCADE,
       deudor uuid NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       acreedor uuid NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       monto numeric(12,2) NOT NULL CHECK (monto > 0),
       motivo text,
       creado_por uuid REFERENCES ${S}.usuarios(id) ON DELETE SET NULL,
       creado timestamptz NOT NULL DEFAULT now(),
       pagado_en timestamptz,
       pagado_por uuid REFERENCES ${S}.usuarios(id) ON DELETE SET NULL,
       CHECK (deudor <> acreedor)
     )`,
    `CREATE TABLE IF NOT EXISTS ${S}.programados_avisos (
       programado_id uuid NOT NULL REFERENCES ${S}.programados(id) ON DELETE CASCADE,
       periodo text NOT NULL,
       tipo text NOT NULL,                 -- 'antes' (2 días antes) | 'dia' (el día que vence)
       enviado timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (programado_id, periodo, tipo)
     )`,
    // Aviso "se cobra mañana" de cada suscripción (Netflix, Spotify…): una vez por cobro esperado.
    `CREATE TABLE IF NOT EXISTS ${S}.suscripciones_avisos (
       usuario_id uuid NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       comercio text NOT NULL,
       fecha date NOT NULL,                -- día en que se espera el cobro
       enviado timestamptz NOT NULL DEFAULT now(),
       PRIMARY KEY (usuario_id, comercio, fecha)
     )`,
  ];
  for (const q of sql) await pool.query(q);
}

/** Crea las categorías iniciales de un usuario o de un grupo. */
export async function sembrarCategorias(db, { usuarioId = null, grupoId = null }) {
  const base = grupoId ? CATEGORIAS_GRUPO : CATEGORIAS_PERSONALES;
  let orden = 0;
  for (const [nombre, icono, color] of base) {
    await db.query(
      `INSERT INTO ${S}.categorias (usuario_id, grupo_id, nombre, icono, color, clave, orden)
       VALUES ($1, $2, $3, $4, $5, $3, $6) ON CONFLICT DO NOTHING`,
      [usuarioId, grupoId, nombre, icono, color, orden++]
    );
  }
}
