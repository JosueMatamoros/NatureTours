// QR + afiche de reseller generados en el navegador (mismo diseño que
// scripts/generate-reseller-flyer.mjs). El afiche usa una base fija sin QR
// (public/flyers/reseller-flyer-base.jpg, generada con `--base`) y aquí
// solo se dibuja encima el QR del reseller.
// Los QR de reseller NUNCA llevan logo al centro. Corrección de errores 'H'.
import QRCode from "qrcode";

export const EMERALD = "#064e3b";
const QR_SIZE = 1400;
const MARGIN = 2;
// Posición del QR en la base del afiche (la imprime el script con --base).
const FLYER = { w: 1240, h: 1754, qrX: 645, qrY: 960, qrSize: 460, base: "/flyers/reseller-flyer-base.jpg" };

export const resellerUrl = (id) => `https://naturetourslafortuna.com/reseller/${id}`;

export const slugify = (s) =>
  String(s || "reseller")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "reseller";

function modulePath(x, y, s, top, right, bottom, left, r) {
  const rTL = !top && !left, rTR = !top && !right, rBR = !bottom && !right, rBL = !bottom && !left;
  const x1 = x + s, y1 = y + s;
  let d = `M ${x + (rTL ? r : 0)} ${y} L ${x1 - (rTR ? r : 0)} ${y} `;
  if (rTR) d += `Q ${x1} ${y} ${x1} ${y + r} `;
  d += `L ${x1} ${y1 - (rBR ? r : 0)} `;
  if (rBR) d += `Q ${x1} ${y1} ${x1 - r} ${y1} `;
  d += `L ${x + (rBL ? r : 0)} ${y1} `;
  if (rBL) d += `Q ${x} ${y1} ${x} ${y1 - r} `;
  d += `L ${x} ${y + (rTL ? r : 0)} `;
  if (rTL) d += `Q ${x} ${y} ${x + r} ${y} `;
  return d + "Z ";
}

/** SVG del QR (módulos redondeados, ojos redondeados, fondo transparente). */
export function qrSvg(url, color = EMERALD) {
  const { data: m, size } = QRCode.create(url, { errorCorrectionLevel: "H" }).modules;
  const dark = (r, c) => r >= 0 && r < size && c >= 0 && c < size && m[r * size + c] !== 0;
  const finder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
  const ms = QR_SIZE / (size + MARGIN * 2);
  let d = "";
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      if (!dark(r, c) || finder(r, c)) continue;
      d += modulePath((c + MARGIN) * ms, (r + MARGIN) * ms, ms, dark(r - 1, c), dark(r, c + 1), dark(r + 1, c), dark(r, c - 1), ms * 0.42);
    }
  let eyes = "";
  for (const [row, col] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    const fx = (col + MARGIN) * ms, fy = (row + MARGIN) * ms, k = ms * 0.9, h = ms * 0.5;
    eyes += `<path fill-rule="evenodd" d="
      M ${fx + k} ${fy} H ${fx + 7 * ms - k} Q ${fx + 7 * ms} ${fy} ${fx + 7 * ms} ${fy + k}
      V ${fy + 7 * ms - k} Q ${fx + 7 * ms} ${fy + 7 * ms} ${fx + 7 * ms - k} ${fy + 7 * ms}
      H ${fx + k} Q ${fx} ${fy + 7 * ms} ${fx} ${fy + 7 * ms - k} V ${fy + k} Q ${fx} ${fy} ${fx + k} ${fy} Z
      M ${fx + ms + h} ${fy + ms} H ${fx + 6 * ms - h} Q ${fx + 6 * ms} ${fy + ms} ${fx + 6 * ms} ${fy + ms + h}
      V ${fy + 6 * ms - h} Q ${fx + 6 * ms} ${fy + 6 * ms} ${fx + 6 * ms - h} ${fy + 6 * ms}
      H ${fx + ms + h} Q ${fx + ms} ${fy + 6 * ms} ${fx + ms} ${fy + 6 * ms - h}
      V ${fy + ms + h} Q ${fx + ms} ${fy + ms} ${fx + ms + h} ${fy + ms} Z"/>
      <rect x="${fx + 2 * ms}" y="${fy + 2 * ms}" width="${3 * ms}" height="${3 * ms}" rx="${ms * 0.7}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${QR_SIZE}" height="${QR_SIZE}" viewBox="0 0 ${QR_SIZE} ${QR_SIZE}"><path d="${d}" fill="${color}"/><g fill="${color}">${eyes}</g></svg>`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    img.src = src;
  });
}

const svgImage = (svg) => loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);

const toBlob = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo generar la imagen"))), "image/png"),
  );

/** PNG del QR solo (transparente), 1400×1400. */
export async function qrPng(url, color = EMERALD) {
  const c = document.createElement("canvas");
  c.width = c.height = QR_SIZE;
  c.getContext("2d").drawImage(await svgImage(qrSvg(url, color)), 0, 0, QR_SIZE, QR_SIZE);
  return toBlob(c);
}

/** PNG del afiche A4 (1240×1754) con el QR del reseller. */
export async function flyerPng(url) {
  const [base, qr] = await Promise.all([loadImage(FLYER.base), svgImage(qrSvg(url, EMERALD))]);
  const c = document.createElement("canvas");
  c.width = FLYER.w;
  c.height = FLYER.h;
  const ctx = c.getContext("2d");
  ctx.drawImage(base, 0, 0, FLYER.w, FLYER.h);
  ctx.drawImage(qr, FLYER.qrX, FLYER.qrY, FLYER.qrSize, FLYER.qrSize);
  return toBlob(c);
}
