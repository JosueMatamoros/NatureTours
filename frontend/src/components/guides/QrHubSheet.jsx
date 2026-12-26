// "Nuestros QR": los códigos del negocio (reseñas, Instagram, WiFi) rediseñados
// con un mismo estilo para que el guía los enseñe fácil: toca uno y sale en
// grande, con el logo al centro; desliza para pasar al siguiente.
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { FaGoogle, FaInstagram, FaTripadvisor, FaWifi } from "react-icons/fa";
import { FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";
import { guideQrCodes } from "../../../services/guide.api";

function GygMark({ className }) {
  return <span className={`grid place-items-center font-black leading-none ${className}`} style={{ fontFamily: "system-ui" }}>G</span>;
}

// Color de cada marca (oscuro lo suficiente para que el QR se lea bien).
const BRAND = {
  google: { icon: FaGoogle, color: "#1a73e8", bg: "from-[#4285F4] to-[#1a73e8]", label: "Reseña en Google" },
  tripadvisor: { icon: FaTripadvisor, color: "#00865f", bg: "from-[#34E0A1] to-[#00865f]", label: "Reseña en Tripadvisor" },
  gyg: { icon: GygMark, color: "#e8461f", bg: "from-[#FF7A59] to-[#e8461f]", label: "Reseña en GetYourGuide" },
  instagram: { icon: FaInstagram, color: "#c13584", bg: "from-[#F58529] via-[#DD2A7B] to-[#8134AF]", label: "Síguenos en Instagram" },
  wifi: { icon: FaWifi, color: "#0f172a", bg: "from-slate-600 to-slate-900", label: "WiFi del negocio" },
};

function BigQr({ code }) {
  const b = BRAND[code.id] || BRAND.wifi;
  const [img, setImg] = useState(null);
  useEffect(() => {
    QRCode.toDataURL(code.data, { errorCorrectionLevel: "H", margin: 1, width: 900, color: { dark: b.color, light: "#ffffff" } }).then(setImg);
  }, [code.data, b.color]);
  const Icon = b.icon;
  return (
    <div className="flex flex-col items-center">
      <div className={`mb-4 flex items-center gap-2 rounded-full bg-gradient-to-r ${b.bg} px-4 py-1.5 text-sm font-black text-white shadow-sm`}>
        <Icon className="h-4 w-4 text-base" /> {code.title}
      </div>
      <div className="relative w-full max-w-[340px] rounded-[2rem] bg-white p-4 shadow-xl ring-1 ring-slate-200">
        {img ? <img src={img} alt={`QR ${code.title}`} className="aspect-square w-full" /> : <div className="aspect-square w-full animate-pulse rounded-2xl bg-slate-100" />}
        {img && (
          <span className={`absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl bg-gradient-to-br ${b.bg} text-white shadow-md ring-4 ring-white`}>
            <Icon className="h-8 w-8 text-3xl" />
          </span>
        )}
      </div>
      <p className="mt-5 text-center text-2xl font-black text-slate-900">{code.subtitle}</p>
      <p className="mt-1 text-center text-sm text-slate-500">Scan with your phone camera</p>
    </div>
  );
}

export default function QrHubSheet({ onClose }) {
  const [codes, setCodes] = useState(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null); // índice del QR en grande
  const touch = useRef(null);

  useEffect(() => {
    guideQrCodes().then((d) => setCodes(d.codes || [])).catch((e) => setErr(e.message || "No se pudieron cargar"));
  }, []);

  if (open != null && codes?.[open]) {
    const go = (i) => setOpen((i + codes.length) % codes.length);
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-slate-50" role="dialog" aria-modal="true"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (touch.current ?? 0); if (dx < -50) go(open + 1); if (dx > 50) go(open - 1); }}>
        <div className="flex items-center justify-between px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button type="button" onClick={() => setOpen(null)} className="flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-bold text-slate-600 hover:bg-slate-100 cursor-pointer">
            <FiChevronLeft className="h-5 w-5" /> Todos
          </button>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-11 w-11 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"><FiX className="h-6 w-6" /></button>
        </div>
        <div className="flex flex-1 items-center justify-center px-6">
          <div key={codes[open].id} className="nt-pop w-full"><BigQr code={codes[open]} /></div>
        </div>
        <div className="flex items-center justify-between px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={() => go(open - 1)} aria-label="Anterior" className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-700 ring-1 ring-slate-200 cursor-pointer"><FiChevronLeft className="h-6 w-6" /></button>
          <div className="flex gap-1.5">
            {codes.map((c, i) => <span key={c.id} className={`h-2 rounded-full transition-all ${i === open ? "w-6 bg-slate-800" : "w-2 bg-slate-300"}`} />)}
          </div>
          <button type="button" onClick={() => go(open + 1)} aria-label="Siguiente" className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-700 ring-1 ring-slate-200 cursor-pointer"><FiChevronRight className="h-6 w-6" /></button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Para enseñar al cliente</p>
            <h2 className="text-lg font-black text-slate-900">Nuestros QR</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"><FiX className="h-5 w-5" /></button>
        </div>
        {!codes ? (
          <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-3xl bg-slate-100" />)}</div>
        ) : err ? (
          <p className="py-6 text-center text-sm text-red-600">{err}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {codes.map((c, i) => {
              const b = BRAND[c.id] || BRAND.wifi;
              const Icon = b.icon;
              return (
                <button key={c.id} type="button" onClick={() => setOpen(i)}
                  className={`relative flex min-h-32 flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br ${b.bg} p-4 text-left text-white shadow-sm transition active:scale-[0.97] cursor-pointer ${codes.length % 2 && i === codes.length - 1 ? "col-span-2" : ""}`}>
                  <span className="pointer-events-none absolute -bottom-6 -right-6 h-24 w-24 rounded-full bg-white/10" />
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20 ring-1 ring-white/30">
                    <Icon className="h-6 w-6 text-2xl" />
                  </span>
                  <span>
                    <span className="block text-base font-black leading-tight">{c.title}</span>
                    <span className="block truncate text-xs font-semibold text-white/85">{b.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
