// Propina: QR fijo a la página /tip (monto, mensaje y PayPal o tarjeta, sin
// pedir datos). El guía se lo muestra al cliente para que lo escanee.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { FiCheck, FiCopy, FiShare2, FiX } from "react-icons/fi";

export const TIP_URL = "https://naturetourslafortuna.com/tip";

export default function TipSheet({ onClose }) {
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    QRCode.toDataURL(TIP_URL, { errorCorrectionLevel: "M", margin: 1, width: 560, color: { dark: "#003087", light: "#ffffff" } }).then(setQr);
  }, []);
  async function copy() {
    try { await navigator.clipboard.writeText(TIP_URL); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* sin portapapeles */ }
  }
  async function share() {
    try { await navigator.share({ title: "Tip – Nature Tours", text: "Thank you! If you'd like to leave a tip for your guide:", url: TIP_URL }); } catch { /* cancelado */ }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Propina · PayPal o tarjeta</p>
            <h2 className="text-lg font-black text-slate-900">Tip for your guide</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"><FiX className="h-5 w-5" /></button>
        </div>
        <div className="mx-auto mt-2 w-full max-w-[280px] rounded-3xl bg-white p-3 ring-1 ring-slate-200 shadow-sm">
          {qr ? <img src={qr} alt="QR PayPal" className="aspect-square w-full" /> : <div className="aspect-square w-full animate-pulse rounded-2xl bg-slate-100" />}
        </div>
        <p className="mt-3 text-center text-sm font-bold text-[#003087]">naturetourslafortuna.com/tip</p>
        <p className="text-center text-xs text-slate-500">Scan with your phone camera · Escanea con la cámara</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={copy}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-bold ring-1 transition cursor-pointer ${copied ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}>
            {copied ? <FiCheck className="h-4 w-4" /> : <FiCopy className="h-4 w-4" />} {copied ? "Copiado" : "Copiar link"}
          </button>
          <button type="button" onClick={share}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#0070ba] text-sm font-bold text-white hover:brightness-95 cursor-pointer">
            <FiShare2 className="h-4 w-4" /> Compartir
          </button>
        </div>
      </div>
    </div>
  );
}
