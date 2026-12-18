// Estado de pago de una reserva para pintarla:
//   noshow → rojo suave · owes → debe (naranja) · ota → la paga la plataforma (gris,
//   hasta que llega el recibo de Viator) · paid → pagada (verde).
export const OTA_NAME = { viator: "Viator", gyg: "GetYourGuide", localbird: "Localbird" };
export function payState(r) {
  if (r.noShow) return "noshow";
  if (r.owes) return "owes";
  if (OTA_NAME[r.source] && !r.otaPaid) return "ota";
  return "paid";
}
export const PAY_BAR = {
  noshow: "bg-red-300",
  owes: "bg-orange-300",
  ota: "bg-slate-200",
  paid: "bg-emerald-300",
};

