// Estado de pago de una reserva para pintarla:
//   noshow → gris · owes → debe (rojo suave) · ota → la paga la plataforma (gris,
//   hasta que llega el recibo de Viator) · paid → pagada (verde).
export const OTA_NAME = { viator: "Viator", gyg: "GetYourGuide", localbird: "Localbird" };
export function payState(r) {
  if (r.noShow) return "noshow";
  if (r.owes) return "owes";
  if (OTA_NAME[r.source] && !r.otaPaid) return "ota";
  return "paid";
}
export const PAY_BAR = {
  noshow: "bg-slate-300",
  owes: "bg-rose-400",
  ota: "bg-slate-300",
  paid: "bg-emerald-400",
};

