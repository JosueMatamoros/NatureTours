// Panel del saldo: se abre al tocar "Debe $X". El link siempre lleva la comisión
// de PayPal (5.4 %); se crea y lo copias, lo mandas por WhatsApp o por correo. El correo queda
// en la conversación del cliente (la ven Josué y Andrés; los demás solo envían).
import { useEffect, useState } from "react";
import { FiCheck, FiCopy, FiMail, FiX } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import { payLink } from "../../../services/guide.api";

const money = (n) => `$${Number(n).toFixed(2)}`;

export default function PayLinkSheet({ r, onClose }) {
  const [cur, setCur] = useState(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [mail, setMail] = useState("idle"); // idle | sending | sent

  useEffect(() => {
    let alive = true;
    payLink(r.id, true)
      .then((d) => alive && setCur(d))
      .catch((e) => alive && setErr(e.message || "No se pudo crear el link"));
    return () => { alive = false; };
  }, [r.id]);

  const due = r.balanceDue;
  const feeTotal = cur?.total ?? Math.round(due * 1.054 * 100) / 100;
  const phone = (cur?.phone || "").replace(/\D/g, "");

  async function copy() {
    try { await navigator.clipboard.writeText(cur.url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* sin portapapeles */ }
  }
  async function sendMail() {
    setMail("sending"); setErr("");
    try { await payLink(r.id, true, true); setMail("sent"); }
    catch (e) { setMail("idle"); setErr(e.message || "No se pudo enviar"); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Cobrar saldo</p>
            <h2 className="truncate text-lg font-black text-slate-900">{r.customer?.name || "Cliente"}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"><FiX className="h-5 w-5" /></button>
        </div>

        <div className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
          <p className="text-xs font-bold text-emerald-700">Total a pagar</p>
          <p className="mt-0.5 text-3xl font-black tabular-nums text-slate-900">{money(feeTotal)}</p>
          <p className="mt-0.5 text-xs text-slate-500">Saldo {money(due)} + 5.4 % de comisión PayPal</p>
        </div>

        <div className="mt-4 rounded-2xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
          <p className="truncate font-mono text-[11px] text-slate-500">{cur ? cur.url : err || "Creando link…"}</p>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" disabled={!cur} onClick={copy}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-bold ring-1 transition disabled:opacity-50 cursor-pointer ${copied ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}>
            {copied ? <FiCheck className="h-5 w-5" /> : <FiCopy className="h-5 w-5" />} {copied ? "Copiado" : "Copiar"}
          </button>
          <a href={cur ? `https://wa.me/${phone}?text=${encodeURIComponent(cur.text)}` : undefined} target="_blank" rel="noreferrer"
            aria-disabled={!cur}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-[#25D366] text-xs font-bold text-white transition hover:brightness-95 ${cur ? "" : "pointer-events-none opacity-50"}`}>
            <FaWhatsapp className="h-5 w-5" /> WhatsApp
          </a>
          <button type="button" disabled={!cur || !cur.email || mail !== "idle"} onClick={sendMail}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-bold transition disabled:cursor-default cursor-pointer ${mail === "sent" ? "bg-emerald-600 text-white" : "bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"}`}>
            {mail === "sent" ? <FiCheck className="h-5 w-5" /> : <FiMail className="h-5 w-5" />}
            {mail === "sent" ? "Enviado" : mail === "sending" ? "Enviando…" : "Correo"}
          </button>
        </div>
        {cur && !cur.email && <p className="mt-2 text-center text-xs text-slate-400">Este cliente no tiene correo.</p>}
        {err && cur && <p className="mt-2 text-center text-xs font-semibold text-red-600">{err}</p>}
      </div>
    </div>
  );
}
