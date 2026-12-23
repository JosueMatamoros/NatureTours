// Hoja de contacto de un cliente (desde su reserva): llamar, WhatsApp y
// correo (en la app), y guardar/corregir el teléfono y el correo.
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiEdit2, FiMail, FiMessageCircle, FiPhone, FiX } from "react-icons/fi";
import SourceChip from "../SourceChip";
import { mailContact, mailSaveContact } from "../../../services/guide.api";
import { toWhatsAppE164 } from "../../utils/phone";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const dayLabel = (ymd) => { const [, m, d] = ymd.split("-").map(Number); return `${d} ${MONTHS[m - 1]}`; };
const inputCls = "h-11 w-full rounded-xl bg-slate-50 px-3 text-base text-slate-800 ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500";

function Action({ href, onClick, icon, label, tone }) {
  const cls = `flex flex-1 flex-col items-center gap-1 rounded-2xl py-3 text-xs font-bold transition cursor-pointer ${tone}`;
  const inner = (<>{React.createElement(icon, { className: "h-5 w-5" })}{label}</>);
  return href
    ? <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cls}>{inner}</a>
    : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export default function ContactSheet({ bookingId, onClose, canMail: canMailProp = false }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("view"); // view | edit
  const [form, setForm] = useState({ phone: "", email: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    mailContact(bookingId)
      .then((r) => { if (alive) setData(r); })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [bookingId]);

  const c = data?.contact;
  const canMail = canMailProp || !!data?.canMail; // solo Josué y Andrés: correo y editar

  function startEdit() {
    setForm({ phone: c.phone || "", email: c.relay ? "" : c.email || "" });
    setMode("edit");
  }
  // Abre el chat de este cliente (el que ya existe o uno vacío).
  function startWrite() {
    navigate(data.threadId ? `/asistencia/mensajes?c=${data.threadId}` : `/asistencia/mensajes?reserva=${bookingId}`);
  }

  async function save() {
    setBusy(true); setError("");
    try {
      const r = await mailSaveContact(bookingId, { phone: form.phone.trim(), email: form.email.trim() });
      setData((d) => ({ ...d, contact: r.contact }));
      setMode("view");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Contactar</p>
            {c ? (
              <>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <h2 className="truncate text-lg font-black text-slate-900">{c.name || "Sin nombre"}</h2>
                  <SourceChip source={c.source} />
                </div>
                <p className="text-xs text-slate-500">
                  {dayLabel(c.date)} · {c.time} · {c.pax} persona{c.pax === 1 ? "" : "s"}
                  {c.externalRef && <span className="ml-1.5 font-mono text-[11px] text-slate-400">{c.externalRef}</span>}
                </p>
              </>
            ) : (
              <div className="mt-1 h-6 w-40 animate-pulse rounded bg-slate-100" />
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer">
            <FiX className="h-5 w-5" />
          </button>
        </div>

        {!c && !error && <div className="h-28 animate-pulse rounded-2xl bg-slate-50" />}

        {c && mode === "view" && (
          <>
            <div className="flex gap-2">
              {c.phone && <Action href={`tel:${c.phone}`} icon={FiPhone} label="Llamar" tone="bg-sky-50 text-sky-700 hover:bg-sky-100" />}
              {c.phone && <Action href={`https://wa.me/${toWhatsAppE164(c.phone, "")}`} icon={FiMessageCircle} label="WhatsApp" tone="bg-emerald-50 text-emerald-700 hover:bg-emerald-100" />}
              {canMail && c.email && <Action onClick={startWrite} icon={FiMail} label="Correo" tone="bg-violet-50 text-violet-700 hover:bg-violet-100" />}
            </div>
            {!c.phone && (canMail ? !c.email : true) && (
              <p className="rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-800">Este cliente no tiene {canMail ? "teléfono ni correo guardado" : "teléfono guardado"}.</p>
            )}

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="text-slate-400">Teléfono</dt>
                <dd className="truncate font-semibold text-slate-800">{c.phone || "—"}</dd>
              </div>
              {canMail && <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="text-slate-400">Correo</dt>
                <dd className="min-w-0 truncate text-right font-semibold text-slate-800">{c.email || "—"}</dd>
              </div>}
            </dl>
            {canMail && c.relay && (
              <p className="mt-2 text-xs text-slate-400">
                Correo de {c.source === "gyg" ? "GetYourGuide" : "Viator"}: al cliente le llega como mensaje en su app.
              </p>
            )}

            {canMail && <button type="button" onClick={startEdit}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer">
              <FiEdit2 className="h-4 w-4" /> {c.phone || c.email ? "Editar contacto" : "Agregar teléfono o correo"}
            </button>}
          </>
        )}

        {c && mode === "edit" && (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Teléfono</span>
              <input className={inputCls} type="tel" inputMode="tel" placeholder="+1 555 123 4567"
                value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold uppercase text-slate-500">Correo</span>
              <input className={inputCls} type="email" inputMode="email" autoCapitalize="off" autoCorrect="off"
                placeholder={c.relay ? "Correo personal del cliente (opcional)" : "cliente@correo.com"}
                value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode("view")}
                className="flex-1 rounded-xl py-3 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 cursor-pointer">Cancelar</button>
              <button type="button" onClick={save} disabled={busy}
                className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer">
                {busy ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </div>
        )}

        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
