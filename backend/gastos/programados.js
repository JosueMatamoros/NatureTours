// Pagos programados de un grupo (agua, luz, alquiler…): cada mes vencen un día,
// se avisa a todo el grupo 2 días antes y el día que vence, y al marcarlos
// pagados quedan como un gasto del grupo a nombre de quien pagó.
import { pool } from "../db.js";
import { S } from "./esquema.js";
import { avisarUsuario } from "./push.js";

export const TZ = "America/Costa_Rica";
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const EMOJI = { Droplet: "💧", Lightbulb: "💡", Zap: "💡", House: "🏠", Wifi: "📶" };
const DIAS_ANTES = 2;
const HORA_AVISOS = 7; // no avisar de madrugada

const colones = (n) => "₡" + Math.round(Number(n) || 0).toLocaleString("en-US");

/** Hoy en Costa Rica: { fecha: 'YYYY-MM-DD', periodo: 'YYYY-MM', hora } */
export function hoyCR(ahora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(ahora).map((x) => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, periodo: `${p.year}-${p.month}`, hora: Number(p.hour) };
}

/** Fecha en que vence en un periodo (el 31 = último día del mes). */
export function venceEl(periodo, dia) {
  if (!dia) return null;
  const [y, m] = periodo.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${periodo}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

const diasEntre = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

/** "enero" para el mes que cubre un pago adelantado del periodo. */
export function mesQueCubre(periodo) {
  const [, m] = periodo.split("-").map(Number);
  return MESES[m % 12];
}

export function nombreDelPago(p, periodo) {
  return p.adelantado ? `${p.nombre} de ${mesQueCubre(periodo)}` : p.nombre;
}

/** Programados de varios grupos con su estado en el mes actual. */
export async function listaProgramados(db, grupoIds) {
  if (!grupoIds.length) return {};
  const { fecha: hoy, periodo } = hoyCR();
  const q = await db.query(
    `SELECT p.id, p.grupo_id, p.nombre, p.icono, p.tipo, p.monto::float AS monto, p.dia, p.numero_servicio AS "numeroServicio",
            p.adelantado, p.categoria_id AS "categoriaId", c.nombre AS categoria,
            to_char(p.fecha, 'YYYY-MM-DD') AS fecha, pp.periodo AS pago_periodo,
            m.id AS mov_id, m.monto::float AS mov_monto, m.usuario_id AS mov_usuario, u.nombre AS mov_quien,
            to_char(m.fecha AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS mov_fecha
     FROM ${S}.programados p
     LEFT JOIN ${S}.categorias c ON c.id = p.categoria_id
     LEFT JOIN LATERAL (
       SELECT x.* FROM ${S}.programados_pagos x JOIN ${S}.movimientos mm ON mm.id = x.movimiento_id AND NOT mm.eliminado
       WHERE x.programado_id = p.id AND (x.periodo = $2 OR p.fecha IS NOT NULL)
       ORDER BY x.creado DESC LIMIT 1
     ) pp ON true
     LEFT JOIN ${S}.movimientos m ON m.id = pp.movimiento_id
     LEFT JOIN ${S}.usuarios u ON u.id = m.usuario_id
     WHERE p.grupo_id = ANY($1) AND p.activo
     ORDER BY p.orden, p.creado`,
    [grupoIds, periodo]
  );
  const out = {};
  for (const r of q.rows) {
    // Única vez: ya pagada en un mes anterior → no se muestra más
    if (r.fecha && r.mov_id && r.pago_periodo < periodo) continue;
    const vence = r.fecha || venceEl(periodo, r.dia);
    (out[r.grupo_id] ||= []).push({
      id: r.id, nombre: r.nombre, titulo: nombreDelPago(r, periodo), icono: r.icono, tipo: r.tipo, monto: r.monto, dia: r.dia,
      numeroServicio: r.numeroServicio, adelantado: r.adelantado, unaVez: Boolean(r.fecha), categoriaId: r.categoriaId, categoria: r.categoria,
      periodo, vence, diasFalta: vence ? diasEntre(hoy, vence) : null,
      pagado: r.mov_id ? { movimientoId: r.mov_id, monto: r.mov_monto, usuarioId: r.mov_usuario, quien: r.mov_quien, fecha: r.mov_fecha } : null,
    });
  }
  return out;
}

/**
 * Manda los avisos que tocan (2 días antes y el día que vence) a todos los
 * miembros del grupo. Cada aviso sale una sola vez por mes.
 */
export async function revisarAvisos() {
  const { fecha: hoy, periodo, hora } = hoyCR();
  if (hora < HORA_AVISOS) return;
  const q = await pool.query(
    `SELECT p.*, to_char(p.fecha, 'YYYY-MM-DD') AS fecha_txt FROM ${S}.programados p
     WHERE p.activo AND (p.dia IS NOT NULL OR p.fecha IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM ${S}.programados_pagos pp JOIN ${S}.movimientos m ON m.id = pp.movimiento_id AND NOT m.eliminado
                       WHERE pp.programado_id = p.id AND (pp.periodo = $1 OR p.fecha IS NOT NULL))`,
    [periodo]
  );
  for (const p of q.rows) {
    const fechaUnica = p.fecha_txt || null;
    const vence = fechaUnica || venceEl(periodo, p.dia);
    const falta = diasEntre(hoy, vence);
    const tipo = falta <= 0 ? "dia" : falta <= DIAS_ANTES ? "antes" : null;
    if (!tipo) continue;
    // Se marca primero: si dos procesos revisan a la vez, solo uno avisa.
    const marca = await pool.query(
      `INSERT INTO ${S}.programados_avisos (programado_id, periodo, tipo) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1`,
      [p.id, fechaUnica ? fechaUnica.slice(0, 7) : periodo, tipo]
    );
    if (!marca.rowCount) continue;
    const titulo = nombreDelPago(p, periodo);
    const emoji = EMOJI[p.icono] || "📅";
    const cuando = falta === 0 ? "vence hoy" : falta < 0 ? "ya venció" : falta === 1 ? "vence mañana" : `vence en ${falta} días`;
    const detalle = [p.numero_servicio ? `Servicio ${p.numero_servicio}` : null, p.tipo === "fijo" && p.monto ? colones(p.monto) : null]
      .filter(Boolean).join(" · ");
    const miembros = await pool.query(`SELECT usuario_id FROM ${S}.grupo_miembros WHERE grupo_id = $1`, [p.grupo_id]);
    await Promise.all(miembros.rows.map((m) => avisarUsuario(m.usuario_id, {
      title: `${emoji} ${titulo} ${cuando}`,
      body: `${detalle ? detalle + " · " : ""}Toca para marcarlo pagado`,
      url: `./#pagos=${p.grupo_id}`,
      tag: `programado-${p.id}-${periodo}`,
    })));
  }
}

/** "Spotify P4AC24DC50" y "Spotify P496A4B2C5" son la misma suscripción. */
const nombreSuscripcion = (c) => String(c || "").toUpperCase().split(/\s+/).filter((w) => !/\d/.test(w)).join(" ").trim() || String(c);

/** Mismo día del mes siguiente (el 31 → último día del mes). */
function mesSiguiente(fecha) {
  const [y, m, d] = fecha.split("-").map(Number);
  const periodo = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return venceEl(periodo, d);
}

/**
 * Suscripciones (categoría "Suscripciones"): con el último cobro de cada una se
 * calcula el siguiente (mismo día del mes que viene) y se avisa el día antes
 * a quien la paga. Solo las personales (sin grupo) y cobradas en los últimos
 * 45 días (las canceladas dejan de avisar solas). Si un cobro se adelanta, ese
 * cobro pasa a ser la fecha base y el próximo aviso se corre con él.
 */
export async function revisarSuscripciones() {
  const { fecha: hoy, hora } = hoyCR();
  if (hora < HORA_AVISOS) return;
  const q = await pool.query(
    `SELECT m.usuario_id, m.comercio, coalesce(m.comercio_banco, m.comercio) AS banco, m.monto::float AS monto, m.moneda, m.monto_original::float AS original,
            to_char(m.fecha AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS dia
     FROM ${S}.movimientos m JOIN ${S}.categorias c ON c.id = m.categoria_id
     WHERE c.nombre = 'Suscripciones' AND NOT m.eliminado AND m.grupo_id IS NULL -- solo personales (no las del negocio)
       AND m.fecha > now() - interval '45 days'
     ORDER BY m.fecha`
  );
  const ultimo = new Map(); // usuario|suscripción → último cobro
  for (const r of q.rows) ultimo.set(`${r.usuario_id}|${nombreSuscripcion(r.banco)}`, r); // agrupa por el nombre del banco
  for (const [key, r] of ultimo) {
    const proximo = mesSiguiente(r.dia);
    if (diasEntre(hoy, proximo) !== 1) continue;
    const nombre = key.split("|")[1];
    const marca = await pool.query(
      `INSERT INTO ${S}.suscripciones_avisos (usuario_id, comercio, fecha) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1`,
      [r.usuario_id, nombre, proximo]
    );
    if (!marca.rowCount) continue;
    const monto = r.moneda === "USD" && r.original ? `$${r.original.toFixed(2)}` : colones(r.monto);
    await avisarUsuario(r.usuario_id, {
      title: `📺 ${r.comercio.replace(/\s+\S*\d\S*/g, "").trim()} se cobra mañana`,
      body: `${monto} · como el ${Number(r.dia.slice(8))} del mes pasado`,
      url: "./",
      tag: `suscripcion-${nombre}-${proximo}`,
    });
  }
}

let corriendo = false;
/** Revisa los avisos cada 15 minutos mientras el servidor está despierto. */
export function iniciarAvisosProgramados() {
  const correr = async () => {
    if (corriendo) return;
    corriendo = true;
    try { await revisarAvisos(); await revisarSuscripciones(); } catch (e) { console.error("gastos programados avisos:", e.message); } finally { corriendo = false; }
  };
  setTimeout(correr, 30 * 1000);
  setInterval(correr, 15 * 60 * 1000);
  return correr;
}
