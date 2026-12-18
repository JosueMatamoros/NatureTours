// Estado de pago de una reserva (para la barrita y el botón):
//   owes  → debe saldo (naranja)
//   ota   → la paga la plataforma y todavía no llega su recibo (gris)
//   paid  → pagada (verde)
//   noshow → "no llegó" con saldo pendiente (no hay nada que cobrar: gris)
// Un "no llegó" de Viator/GYG se paga igual: la barra sigue el pago (gris hasta
// que llega el recibo, verde cuando lo pagan), no la asistencia.
export const OTA_NAME = { viator: "Viator", gyg: "GetYourGuide", localbird: "Localbird" };
export function payState(r) {
  if (r.owes) return r.noShow ? "noshow" : "owes";
  if (OTA_NAME[r.source] && !r.otaPaid) return "ota";
  return "paid";
}
export const PAY_BAR = {
  noshow: "bg-slate-200",
  owes: "bg-orange-300",
  ota: "bg-slate-200",
  paid: "bg-emerald-300",
};
