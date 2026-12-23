// Hoja de contacto de un cliente (desde su reserva): llamar, WhatsApp y
// correo (en la app), y guardar/corregir el teléfono y el correo.
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiEdit2, FiMail, FiMessageCircle, FiPhone, FiSend, FiX } from "react-icons/fi";
import SourceChip from "../SourceChip";
import { mailCompose, mailContact, mailSaveContact } from "../../../services/guide.api";
import { toWhatsAppE164 } from "../../utils/phone";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (ymd) => { const [, m, d] = ymd.split("-").map(Number); return `${d} ${MONTHS[m - 1]}`; };
const dayLabelEn = (ymd) => { const [, m, d] = ymd.split("-").map(Number); return `${MONTHS_EN[m - 1]} ${d}`; };
const inputCls = "h-11 w-full rounded-xl bg-slate-50 px-3 text-base text-slate-800 ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500";

function Action({ href, onClick, icon, label, tone }) {
  const cls = `flex flex-1 flex-col items-center gap-1 rounded-2xl py-3 text-xs font-bold transition cursor-pointer ${tone}`;
  const inner = (<>{React.createElement(icon, { className: "h-5 w-5" })}{label}</>);
  return href
    ? <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cls}>{inner}</a>
    : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export default function ContactSheet({ bookingId, onClose }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("view"); // view | edit | write
  const [form, setForm] = useState({ phone: "", email: "" });
  const [msg, setMsg] = useState({ subject: "", body: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    mailContact(bookingId)
      .then((r) => { if (alive) setData(r); })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [bookingId]);

  const c = data?.contact;

  function startEdit() {
    setForm({ phone: c.phone || "", email: c.relay ? "" : c.email || "" });
    setMode("edit");
  }
  function startWrite() {
    if (data.threadId) { navigate(`/asistencia/mensajes?c=${data.threadId}`); return; }
    setMsg({ subject: `Your tour with Nature Tours La Fortuna – ${dayLabelEn(c.date)}`, body: "" });
    setMode("write");
  }

  async function save() {
    setBusy(true); setError("");
    try {
      const r = await mailSaveContact(bookingId, { phone: form.phone.trim(), email: form.email.trim() });
      setData((d) => ({ ...d, contact: r.contact }));
      setMode("view");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function send() {
    if (!msg.body.trim()) return setError("Escribe el mensaje");
    setBusy(true); setError("");
    try {
      const r = await mailCompose({ bookingId, subject: msg.subject.trim(), body: msg.body.trim() });
      navigate(`/asistencia/mensajes?c=${r.threadId}`);
    } catch (e) { setError(e.message); setBusy(false); }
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
              {c.email && <Action onClick={startWrite} icon={FiMail} label={data.threadId ? "Ver correos" : "Correo"} tone="bg-violet-50 text-violet-700 hover:bg-violet-100" />}
            </div>
            {!c.phone && !c.email && (
              <p className="rounded-2xl bg-amber-50 px-3 py-3 text-sm text-amber-800">Este cliente no tiene teléfono ni correo guardado.</p>
            )}

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="text-slate-400">Teléfono</dt>
                <dd className="truncate font-semibold text-slate-800">{c.phone || "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="text-slate-400">Correo</dt>
                <dd className="min-w-0 truncate text-right font-semibold text-slate-800">{c.email || "—"}</dd>
              </div>
            </dl>
            {c.relay && (
              <p className="mt-2 text-xs text-slate-400">
                Correo de {c.source === "gyg" ? "GetYourGuide" : "Viator"}: al cliente le llega como mensaje en su app.
              </p>
            )}

            <button type="button" onClick={startEdit}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer">
              <FiEdit2 className="h-4 w-4" /> {c.phone || c.email ? "Editar contacto" : "Agregar teléfono o correo"}
            </button>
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

        {c && mode === "write" && (
          <div className="space-y-3">
            <p className="truncate text-xs text-slate-500">Para: <span className="font-semibold text-slate-700">{c.email}</span></p>
            <input className={inputCls} placeholder="Asunto" value={msg.subject}
              onChange={(e) => setMsg((m) => ({ ...m, subject: e.target.value }))} />
            <textarea autoFocus rows={6} placeholder="Escribe el mensaje…" value={msg.body}
              onChange={(e) => setMsg((m) => ({ ...m, body: e.target.value }))}
              className="w-full resize-none rounded-xl bg-slate-50 px-3 py-2.5 text-base text-slate-800 ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setMode("view")}
                className="flex-1 rounded-xl py-3 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 cursor-pointer">Cancelar</button>
              <button type="button" onClick={send} disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer">
                <FiSend className="h-4 w-4" /> {busy ? "Enviando…" : "Enviar"}
              </button>
            </div>
          </div>
        )}

        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
