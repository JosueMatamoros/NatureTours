// Bandeja de mensajes (/asistencia/mensajes): conversaciones por correo con
// los clientes. Solo para quien tiene el permiso (Josué y Andrés).
// ?c=<id> abre una conversación; "Nuevo" escribe a cualquier correo.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FiAlertCircle, FiArrowLeft, FiCamera, FiCheck, FiDollarSign, FiZap, FiEdit, FiGlobe, FiMail, FiPaperclip, FiSearch, FiSend, FiCalendar, FiImage, FiX, FiMic, FiFileText } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import SourceChip from "../components/SourceChip";
import { albumForSlot, guideMe, payLink, mailCompose, mailAssist, mailContact, mailFlag, mailTranslate, mailReply, mailThread, mailThreads } from "../../services/guide.api";

// Correos que manda el sistema solo: en el chat se ven como una línea.
const AUTO_LABEL = {
  reminder: "Se envió recordatorio del tour",
  review: "Se envió correo para pedir reseña",
  confirmation: "Se envió confirmación de la reserva",
  payment: "Se envió recibo de pago",
  checkout: "Se envió aviso de pago pendiente",
};
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Mientras la pantalla está abierta: vuelve a pedir cada 20 s y al regresar a
// la app (si no, un correo nuevo no aparece hasta salir y volver a entrar).
function useLiveRefresh(fn, enabled = true) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    if (!enabled) return;
    const tick = () => { if (document.visibilityState === "visible") ref.current(); };
    const iv = setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); };
  }, [enabled]);
}

// Conversación de WhatsApp (las demás son por correo): el logo, sin texto, para no cortar el nombre.
function WaIcon({ className = "h-4 w-4" }) {
  return <FaWhatsapp className={`shrink-0 text-[#25D366] ${className}`} aria-label="WhatsApp" role="img" />;
}
const CANALES = [["all", "Todos"], ["whatsapp", "WhatsApp"], ["email", "Correo"]];

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const dayLabel = (ymd) => { const [, m, d] = ymd.split("-").map(Number); return `${d} ${MONTHS[m - 1]}`; };
const clock = (hhmm) => { const [h, m] = String(hhmm || "").split(":").map(Number); return Number.isNaN(h) ? "" : `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

// Achica una foto en el teléfono: la grande (para el correo) y una miniatura
// (para verla en el chat). JPEG para que pese poco.
function shrink(file, max, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo leer la foto")); };
    img.src = url;
  });
}
async function toPhoto(file) {
  return { data: await shrink(file, 1600, 0.82), thumb: await shrink(file, 480, 0.7) };
}

// "14:05" hoy, "ayer", "21 dic" este año, "21 dic 2025" otros años.
function whenShort(iso) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("es-CR", { hour: "numeric", minute: "2-digit" });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "ayer";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ""}`;
}

function whenLong(iso) {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${d.toLocaleTimeString("es-CR", { hour: "numeric", minute: "2-digit" })}`;
}

function Shell({ children }) {
  return (
    <div className="min-h-dvh bg-slate-50 pt-[env(safe-area-inset-top)]">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-slate-50" />
      <div className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top))] max-w-lg flex-col px-4">{children}</div>
    </div>
  );
}

function BackButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} aria-label="Volver"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:bg-slate-100 cursor-pointer">
      <FiArrowLeft className="h-5 w-5" />
    </button>
  );
}

// ─── Lista ────────────────────────────────────────────────────────────────────
// Lo último que se cargó: al volver de un chat la lista sale al instante y se
// actualiza por detrás (sin pantalla de carga).
const cache = { inbox: null, threads: new Map() };

function Inbox({ onOpen, onNew, onBack }) {
  const [q, setQ] = useState("");
  const [canal, setCanal] = useState(() => cache.canal || "all");
  useEffect(() => { cache.canal = canal; }, [canal]);
  const [state, setState] = useState(() => cache.inbox || { term: null, threads: [] });
  const term = q.trim();

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      mailThreads(term)
        .then((r) => {
          if (!alive) return;
          const next = { term, threads: r.threads || [] };
          if (!term) cache.inbox = next;
          setState(next);
        })
        .catch(() => { if (alive) setState((s) => (s.term === term ? s : { term, threads: [] })); });
    }, term ? 250 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [term]);
  useEffect(() => { if (!term && state.term === "") cache.inbox = state; }, [state, term]);
  useLiveRefresh(() => {
    mailThreads("").then((r) => { const next = { term: "", threads: r.threads || [] }; cache.inbox = next; setState(next); }).catch(() => {});
  }, !term);

  const loading = state.term !== term;
  const shown = canal === "all" ? state.threads : state.threads.filter((t) => (t.channel || "email") === canal);
  const [hint, setHint] = useState("");

  // Mantener presionado → marcar/desmarcar "hay que hacer algo".
  const press = useRef({ timer: null, fired: false });
  function pressStart(t) {
    press.current.fired = false;
    clearTimeout(press.current.timer);
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      const flagged = !t.flagged;
      try { navigator.vibrate?.(30); } catch { /* nada */ }
      setState((s) => ({ ...s, threads: s.threads.map((x) => (x.id === t.id ? { ...x, flagged } : x)) }));
      setHint(flagged ? "Marcado: hay que hacer algo" : "Marca quitada");
      setTimeout(() => setHint(""), 1800);
      mailFlag(t.id, flagged).catch(() => {
        setState((s) => ({ ...s, threads: s.threads.map((x) => (x.id === t.id ? { ...x, flagged: !flagged } : x)) }));
        setHint("No se pudo guardar la marca");
      });
    }, 500);
  }
  const pressEnd = () => clearTimeout(press.current.timer);

  return (
    <>
      <header className="flex items-center gap-3 py-4">
        <BackButton onClick={onBack} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-black leading-tight text-slate-900">Mensajes</h1>
          <p className="text-xs font-medium text-slate-400">Correo y WhatsApp de clientes</p>
        </div>
        <button type="button" onClick={onNew}
          className="inline-flex h-11 items-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm shadow-emerald-600/30 hover:bg-emerald-700 cursor-pointer">
          <FiEdit className="h-4 w-4" /> Nuevo
        </button>
      </header>
      {hint && <div role="status" className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] z-50 mx-auto w-max rounded-full bg-slate-900 px-4 py-2 text-sm font-bold text-white shadow-lg">{hint}</div>}

      <div className="relative mb-3">
        <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, correo o código"
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label="Buscar conversaciones"
          className="h-11 w-full rounded-xl bg-white pl-10 pr-3 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
      </div>

      <div role="tablist" aria-label="Filtrar por canal" className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-200/60 p-1">
        {CANALES.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={canal === k} onClick={() => setCanal(k)}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition cursor-pointer ${canal === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            {k === "whatsapp" && <WaIcon />}{k === "email" && <FiMail className="h-4 w-4" />}{label}
          </button>
        ))}
      </div>

      <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        {loading && state.term === null ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3 border-t border-slate-100 px-4 py-3.5 first:border-t-0">
              <span className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-slate-100" />
              <span className="flex-1 space-y-2 py-1"><span className="block h-3.5 w-1/2 animate-pulse rounded bg-slate-100" /><span className="block h-3 w-4/5 animate-pulse rounded bg-slate-100" /></span>
            </div>
          ))
        ) : shown.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><FiMail className="h-6 w-6" /></span>
            <p className="font-semibold text-slate-700">{term || canal !== "all" ? "Sin resultados" : "Aún no hay mensajes"}</p>
            {!term && <p className="mt-1 text-sm text-slate-400">Los correos que escriban los clientes van a aparecer aquí.</p>}
          </div>
        ) : (
          shown.map((t) => (
            <button key={t.id} type="button"
              onClick={() => {
                if (press.current.fired) { press.current.fired = false; return; }
                // Al abrirlo se quita el punto verde (también en la lista guardada).
                setState((s) => ({ ...s, threads: s.threads.map((x) => (x.id === t.id ? { ...x, unread: 0 } : x)) }));
                onOpen(t.id);
              }}
              onPointerDown={() => pressStart(t)} onPointerUp={pressEnd} onPointerLeave={pressEnd} onPointerCancel={pressEnd}
              onContextMenu={(e) => e.preventDefault()}
              style={{ WebkitTouchCallout: "none" }}
              className={`flex w-full select-none items-center gap-3 border-t ${t.flagged ? "bg-amber-50/70" : ""} border-slate-100 px-4 py-3 text-left transition first:border-t-0 hover:bg-slate-50 cursor-pointer`}>
              {/* Izquierda: ⚠️ si se marcó "hay que hacer algo"; si no, punto verde si falta responder */}
              <span className="grid w-4 shrink-0 place-items-center">
                {t.flagged
                  ? <FiAlertCircle className="h-4 w-4 text-amber-600" aria-label="Hay que hacer algo" />
                  : t.unread
                    ? <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-label="Pendiente de responder" />
                    : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  {t.channel === "whatsapp" && <WaIcon className="h-[18px] w-[18px]" />}
                  <span className={`min-w-0 truncate ${t.unread ? "font-black text-slate-900" : "font-semibold text-slate-800"}`}>{t.name || t.email}</span>
                  {t.booking && <SourceChip source={t.booking.source} />}
                  <span className={`ml-auto shrink-0 text-xs ${t.unread ? "font-bold text-emerald-700" : "text-slate-400"}`}>{whenShort(t.lastAt)}</span>
                </span>
                {t.booking && (
                  <span className="mt-1 flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-slate-600">
                    <FiCalendar className="h-3.5 w-3.5 text-slate-400" />
                    {dayLabel(t.booking.date)}{t.booking.time ? ` · ${clock(t.booking.time)}` : ""}
                  </span>
                )}
              </span>
            </button>
          ))
        )}
      </div>
    </>
  );
}

// ─── Nota de voz (WhatsApp) ───────────────────────────────────────────────────
// iPhone graba en audio/mp4 (AAC), que WhatsApp acepta. Chrome solo graba webm,
// que WhatsApp no acepta: ahí el botón avisa.
const AUDIO_TYPES = ["audio/mp4", "audio/aac", "audio/ogg;codecs=opus", "audio/mpeg"];
function VoiceButton({ disabled, onSend, onError }) {
  const [rec, setRec] = useState(null); // { start } mientras graba
  const recRef = useRef(null); // { mr, chunks, type }
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const iv = setInterval(() => setSecs(Math.floor((Date.now() - rec.start) / 1000)), 250);
    return () => clearInterval(iv);
  }, [rec]);

  async function start() {
    const type = typeof MediaRecorder !== "undefined" && AUDIO_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return onError("Este navegador no graba audio en un formato que acepte WhatsApp. Usa el iPhone.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: type });
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.start();
      setSecs(0);
      recRef.current = { mr, chunks, type };
      setRec({ start: Date.now() });
    } catch { onError("No se pudo usar el micrófono."); }
  }
  function stop(send) {
    const r = recRef.current;
    if (!r) return;
    recRef.current = null;
    setRec(null);
    r.mr.onstop = () => {
      r.mr.stream.getTracks().forEach((t) => t.stop());
      if (!send) return;
      const blob = new Blob(r.chunks, { type: r.type.split(";")[0] });
      const fr = new FileReader();
      fr.onload = () => onSend(String(fr.result).replace(/^data:[^;,]+/, `data:${r.type.split(";")[0]}`));
      fr.readAsDataURL(blob);
    };
    r.mr.stop();
  }

  if (rec) {
    return (
      <div className="flex h-11 flex-1 items-center gap-2 rounded-2xl bg-white px-3 shadow-sm ring-1 ring-red-200">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
        <span className="flex-1 text-sm font-semibold tabular-nums text-slate-700">Grabando {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
        <button type="button" onClick={() => stop(false)} aria-label="Cancelar audio" className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"><FiX className="h-5 w-5" /></button>
        <button type="button" onClick={() => stop(true)} aria-label="Enviar audio" className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-white cursor-pointer"><FiSend className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <button type="button" onClick={start} disabled={disabled} aria-label="Grabar nota de voz"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-40 cursor-pointer">
      <FiMic className="h-5 w-5" />
    </button>
  );
}

// Adjuntos de WhatsApp en una burbuja.
// Las reacciones de WhatsApp sobre un mensaje, pegadas abajo de la burbuja como en WhatsApp.
// { in: emoji del cliente, out: emoji del teléfono }
function Reactions({ r, out }) {
  const emojis = [r?.in, r?.out].filter(Boolean);
  if (!emojis.length) return null;
  const who = [r?.in && `el cliente ${r.in}`, r?.out && `el teléfono ${r.out}`].filter(Boolean).join(", ");
  return (
    <span role="img" aria-label={`Reaccionó ${who}`}
      className={`relative -mt-2 inline-flex h-6 items-center gap-0.5 rounded-full bg-white px-1.5 text-sm leading-none shadow-sm ring-1 ring-slate-200 ${out ? "mr-3" : "ml-3"}`}>
      {emojis.join("")}
    </span>
  );
}

function MediaList({ media, out }) {
  return (
    <div className="mb-1.5 space-y-1">
      {media.map((x, i) => x.kind === "image" ? (
        <a key={i} href={x.url} target="_blank" rel="noreferrer">
          <img src={x.url} alt="Foto" loading="lazy" className="max-h-72 w-full rounded-xl object-cover object-top" />
        </a>
      ) : x.kind === "audio" ? (
        <audio key={i} src={x.url} controls preload="metadata" className="w-60 max-w-full" />
      ) : x.kind === "video" ? (
        <video key={i} src={x.url} controls preload="metadata" playsInline className="max-h-72 w-full rounded-xl" />
      ) : (
        <a key={i} href={x.url} target="_blank" rel="noreferrer"
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${out ? "bg-white/15" : "bg-slate-100"}`}>
          <FiFileText className="h-4 w-4 shrink-0" /> <span className="truncate">{x.name || "Documento"}</span>
        </a>
      ))}
    </div>
  );
}

// ─── Conversación ─────────────────────────────────────────────────────────────
// Con `id`: conversación existente. Con `bookingId` (desde "Contactar" en una
// reserva sin conversación): chat vacío; el primer mensaje la crea.
// Acción rápida «Pago»: el link del saldo de la reserva (con la comisión de PayPal, en el idioma
// de la reserva) o un link con monto y concepto a mano. Deja el texto en la caja; no lo envía.
function PayQuickSheet({ booking, onClose, onText, onPhotos, es = false }) {
  const [mode, setMode] = useState(null); // null | "custom"
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [amount, setAmount] = useState("");
  const [concept, setConcept] = useState(() => `${booking.tourName} · ${dayLabel(booking.date)}`);
  const [fee, setFee] = useState(true);
  const amt = Math.round((Number(String(amount).replace(",", ".")) || 0) * 100) / 100;
  const total = fee ? Math.round(amt * 1.054 * 100) / 100 : amt;

  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  async function balance() {
    setBusy(true); setErr("");
    try { const r = await payLink(booking.id, true, false, es ? "es" : undefined); onText(r.text); }
    catch (e) { setErr(e.message || "No se pudo crear el link"); }
    finally { setBusy(false); }
  }
  function custom() {
    if (amt < 1) { setErr("Poné un monto de al menos $1"); return; }
    if (!concept.trim()) { setErr("Poné el concepto"); return; }
    const url = `${window.location.origin}${es ? "/es/servicio" : "/service"}?${new URLSearchParams({ description: concept.trim(), amount: amt.toFixed(2), ...(fee ? { fee: "1" } : {}) })}`;
    onText(es
      ? `Aquí está el link de pago (${concept.trim()}, $${total.toFixed(2)}${fee ? " con la comisión de PayPal" : ""}): ${url}`
      : `Here is the payment link (${concept.trim()}, $${total.toFixed(2)}${fee ? " incl. PayPal fee" : ""}): ${url}`);
  }

  const option = "flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left ring-1 ring-slate-200 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60 cursor-pointer";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Acciones rápidas" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl bg-slate-50 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-lg font-black text-slate-900">{mode === "custom" ? "Monto personalizado" : "Acciones rápidas"}</p>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"><FiX className="h-5 w-5" /></button>
        </div>
        {mode !== "custom" ? (
          <div className="space-y-2">
            {onPhotos && (
              <button type="button" onClick={onPhotos} className={option}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><FiCamera className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-slate-800">Fotos del tour</span>
                  <span className="block text-xs text-slate-500">El link del álbum de su horario</span>
                </span>
              </button>
            )}
            <button type="button" onClick={balance} disabled={busy} className={option}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-700" /> : <FiDollarSign className="h-5 w-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-800">Link de pago · saldo</span>
                <span className="block text-xs text-slate-500">Lo que falta pagar de {booking.tourName}, con la comisión de PayPal</span>
              </span>
            </button>
            <button type="button" onClick={() => { setMode("custom"); setErr(""); }} className={option}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700"><FiEdit className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-800">Link de pago · monto personalizado</span>
                <span className="block text-xs text-slate-500">Vos ponés el monto y el concepto</span>
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-bold text-slate-500">Monto (USD)</span>
              <input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00"
                className="mt-1 w-full rounded-2xl bg-white px-3.5 py-2.5 text-lg font-bold tabular-nums text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-500">Concepto</span>
              <input value={concept} onChange={(e) => setConcept(e.target.value)}
                className="mt-1 w-full rounded-2xl bg-white px-3.5 py-2.5 text-base text-slate-800 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </label>
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={fee} onChange={(e) => setFee(e.target.checked)} className="h-5 w-5 accent-emerald-600" />
              Sumar la comisión de PayPal (5.4 %)
            </label>
            {amt >= 1 && <p className="text-sm text-slate-500">El cliente paga <span className="font-bold tabular-nums text-slate-900">${total.toFixed(2)}</span></p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => { setMode(null); setErr(""); }}
                className="min-h-11 flex-1 rounded-2xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">Atrás</button>
              <button type="button" onClick={custom}
                className="min-h-11 flex-[2] rounded-2xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700 cursor-pointer">Poner en el mensaje</button>
            </div>
          </div>
        )}
        {err && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      </div>
    </div>
  );
}

function Conversation({ id, bookingId, onBack, onGoBooking, onOpened }) {
  const [data, setData] = useState(() => (id && cache.threads.get(id)) || null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState([]);
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);
  const fileRef = useRef(null);

  async function addPhotos(files) {
    setError("");
    try {
      const list = [...files].slice(0, 6 - photos.length);
      const out = [];
      for (const f of list) out.push(await toPhoto(f));
      setPhotos((p) => [...p, ...out].slice(0, 6));
    } catch (e) { setError(e.message); }
  }

  const load = useCallback(() => {
    if (id) return mailThread(id).then((r) => { cache.threads.set(id, r); setData(r); }).catch((e) => setError(e.message));
    return mailContact(bookingId)
      .then((r) => {
        if (r.threadId) { onOpened(r.threadId); return; }
        const c = r.contact;
        if (!c.email) { setError("Este cliente no tiene correo. Agrégalo en \"Contactar\" de su reserva."); }
        setData({ thread: { name: c.name, email: c.email, booking: c }, messages: [], ai: r.ai });
      })
      .catch((e) => setError(e.message));
  }, [id, bookingId, onOpened]);
  useEffect(() => { load(); }, [load]);
  // Solo reemplaza si llegó algo nuevo (no pierde traducciones ni parpadea).
  useLiveRefresh(() => {
    mailThread(id).then((r) => {
      setData((d) => {
        const a = d?.messages || [], b = r.messages || [];
        if (a.length === b.length && a[a.length - 1]?.id === b[b.length - 1]?.id) return d;
        const tr = new Map(a.map((m) => [m.id, m.translation]));
        const next = { ...r, messages: b.map((m) => (m.translation != null || !tr.has(m.id) ? m : { ...m, translation: tr.get(m.id) })) };
        cache.threads.set(id, next);
        return next;
      });
    }).catch(() => {});
  }, !!id && !sending);

  const [openTr, setOpenTr] = useState(() => new Set()); // traducciones desplegadas
  // Traducción automática debajo de cada mensaje (se guarda; solo se pide lo que falta).
  const missing = data?.ai && id ? data.messages.filter((m) => m.body && !m.auto && m.translation == null).length : 0;
  useEffect(() => {
    if (!missing) return;
    let alive = true;
    mailTranslate(id)
      .then((r) => {
        if (!alive || !r.translations) return;
        // Los que no se pudieron traducir se quedan solo con el original.
        setData((d) => ({ ...d, messages: d.messages.map((m) => (m.translation != null ? m : { ...m, translation: r.translations[m.id] ?? "", lang: r.langs?.[m.id] ?? m.lang ?? null })) }));
      })
      .catch(() => {
        if (alive) setData((d) => ({ ...d, messages: d.messages.map((m) => (m.translation != null ? m : { ...m, translation: "" })) }));
      });
    return () => { alive = false; };
  }, [id, missing]);

  // Al escribir: la IA prepara cómo va a salir (idioma de la conversación,
  // inglés por defecto): revisa ortografía o traduce. Se ve debajo del borrador.
  const [prep, setPrep] = useState(null); // { original, final, action, target } | { original, loading } | { original, error }
  const [plain, setPlain] = useState(false); // enviar tal cual lo escribí
  const draft = text.trim();
  // Conversación en español (el último mensaje del cliente con idioma detectado): las acciones
  // rápidas arman su texto en español. La IA igual revisa lo que escribimos.
  const lastLang = data?.messages?.filter((m) => m.direction === "in" && m.lang).at(-1)?.lang || null;
  const spanish = lastLang === "es";
  const useAi = !!data?.ai;
  useEffect(() => {
    if (!useAi || !draft || plain) { setPrep(null); return; }
    let alive = true;
    setPrep((p) => (p?.original === draft && !p.error ? p : { original: draft, loading: true }));
    const t = setTimeout(() => {
      mailAssist(draft, id)
        .then((r) => { if (alive) setPrep({ ...r, original: draft }); })
        .catch((e) => { if (alive) setPrep({ original: draft, error: e.message }); });
    }, 1200);
    return () => { alive = false; clearTimeout(t); };
  }, [draft, useAi, id, plain]);
  const ready = prep && prep.original === draft && prep.final;
  const waiting = !!(useAi && draft && !plain && !ready && !prep?.error);

  async function send() {
    if ((!draft && !photos.length) || sending || waiting) return;
    const body = ready ? prep.final : draft;
    setSending(true); setError("");
    try {
      if (!id) {
        const b = data?.thread?.booking;
        const [, mo, d] = String(b?.date || "").split("-").map(Number);
        const subject = b?.date ? `Your tour with Nature Tours La Fortuna – ${MONTHS_EN[mo - 1]} ${d}` : "Nature Tours La Fortuna";
        const r = await mailCompose({ bookingId, subject, body, images: photos });
        onOpened(r.threadId);
        return;
      }
      await mailReply(id, body, photos);
      setText("");
      setPhotos([]);
      setPlain(false);
      await load();
    } catch (e) { setError(e.message); } finally { setSending(false); }
  }

  const t = data?.thread;
  const b = t?.booking;
  const wa = t?.channel === "whatsapp";

  async function sendAudio(audio) {
    setSending(true); setError("");
    try { await mailReply(id, "", [], audio); await load(); }
    catch (e) { setError(e.message); } finally { setSending(false); }
  }

  // La conversación ocupa justo lo que se ve (visualViewport): encabezado y barra de
  // escribir (con la traducción) quedan fijos y solo se desplazan los mensajes. Con el
  // teclado abierto en iPhone la página ya no se puede bajar a un espacio en blanco.
  const [vp, setVp] = useState(null); // { top, h, max }
  // ¿Está el teclado? En iPhone con iOS nuevo `innerHeight` se achica junto con la vista y la resta
  // daba 0: el teclado abierto no se notaba (se veían la reserva, el ⚡ y el espacio de abajo). Se
  // compara con el alto más grande visto y, en un teléfono, basta con estar escribiendo.
  const [escribiendo, setEscribiendo] = useState(false);
  const tactil = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
  const kb = !!vp && (Math.max(window.innerHeight, vp.max) - vp.h > 120 || (tactil && escribiendo));
  // Con el teclado abierto casi no queda lugar: se esconde la reserva y tocar el encabezado cierra el
  // teclado. Los mensajes se siguen pudiendo subir y bajar mientras se escribe (pedido 01/01).
  const cerrarTeclado = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); };
  useEffect(() => {
    const vv = window.visualViewport;
    const html = document.documentElement, body = document.body;
    const antes = [html.style.overflow, body.style.overflow];
    html.style.overflow = "hidden"; body.style.overflow = "hidden";
    if (!vv) return () => { [html.style.overflow, body.style.overflow] = antes; };
    let ancho = vv.width, max = vv.height;
    const on = () => {
      // Al girar el teléfono el alto más grande vuelve a empezar.
      if (Math.abs(vv.width - ancho) > 40) { ancho = vv.width; max = vv.height; }
      max = Math.max(max, vv.height);
      setVp({ top: vv.offsetTop, h: vv.height, max });
      if (vv.offsetTop === 0 && window.scrollY) window.scrollTo(0, 0);
    };
    on();
    vv.addEventListener("resize", on);
    vv.addEventListener("scroll", on);
    return () => {
      vv.removeEventListener("resize", on);
      vv.removeEventListener("scroll", on);
      [html.style.overflow, body.style.overflow] = antes;
    };
  }, []);

  const rootRef = useRef(null);
  // Escribiendo = el foco está en una caja de texto de la conversación (no en un botón).
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const mira = () => requestAnimationFrame(() => {
      const a = document.activeElement;
      setEscribiendo(!!a && el.contains(a) && (a.tagName === "TEXTAREA" || a.isContentEditable
        || (a.tagName === "INPUT" && !/^(button|submit|checkbox|radio|file|range|color)$/i.test(a.type))));
    });
    el.addEventListener("focusin", mira);
    el.addEventListener("focusout", mira);
    return () => { el.removeEventListener("focusin", mira); el.removeEventListener("focusout", mira); };
  }, []);

  // Con el teclado abierto, arrastrar el dedo (por ejemplo sobre la caja de escribir) movía toda la
  // página en iPhone y la vista daba saltos: mientras está el teclado, nada se arrastra salvo una caja
  // que de verdad tenga más texto del que se ve (lo escrito, la vista previa traducida).
  useEffect(() => {
    const el = rootRef.current;
    if (!el || !kb) return;
    const frena = (e) => {
      for (let n = e.target; n && n !== el; n = n.parentElement) {
        if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return;
      }
      e.preventDefault();
    };
    el.addEventListener("touchmove", frena, { passive: false });
    return () => el.removeEventListener("touchmove", frena);
  }, [kb]);

  // Abajo de todo al abrir, al llegar un mensaje y cuando el teclado achica la vista
  // (si ya estaba abajo); si estaba leyendo más arriba, no lo mueve.
  const scrollRef = useRef(null);
  const abajo = useRef(true);
  const nMsgs = data?.messages?.length ?? 0;
  const vpH = vp?.h, nTr = openTr.size, hayPrep = !!prep;
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && abajo.current) el.scrollTop = el.scrollHeight;
  }, [nMsgs, vpH, nTr, hayPrep]);

  // Fotos del tour: el link del álbum de su horario, listo en la caja para enviarlo.
  const [photosBusy, setPhotosBusy] = useState(false);
  const [paySheet, setPaySheet] = useState(false);
  async function sharePhotos() {
    const b = data?.thread?.booking;
    if (!b?.tourId) return;
    setPhotosBusy(true);
    setError("");
    try {
      const r = await albumForSlot(b.tourId, b.date, b.time);
      // Hasta cuándo se puede bajar, según el álbum (el tour pudo ser hace un par de días).
      const until = r.expiresAt && !Number.isNaN(Date.parse(r.expiresAt))
        ? new Date(r.expiresAt).toLocaleDateString(spanish ? "es-CR" : "en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/Costa_Rica" })
        : null;
      const msg = spanish
        ? `Aquí están las fotos de tu tour 📸\n${r.url}${until ? `\nLas puedes descargar hasta el ${until}.` : ""}`
        : `Here are the photos from your tour 📸\n${r.url}${until ? `\nYou can download them until ${until}.` : ""}`;
      setText((v) => (v.trim() ? `${v.trimEnd()}\n\n${msg}` : msg));
    } catch (e) {
      setError(e.message || "No se pudo abrir el álbum");
    } finally {
      setPhotosBusy(false);
    }
  }

  return (
    <div ref={rootRef} className="fixed inset-x-0 z-30 mx-auto flex max-w-lg flex-col bg-slate-50 px-4 pt-[env(safe-area-inset-top)]"
      style={vp ? { top: vp.top, height: vp.h } : { top: 0, height: "100dvh" }}>
      <header onPointerDown={kb ? cerrarTeclado : undefined}
        className={`-mx-4 flex shrink-0 items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 ${kb ? "py-2" : "py-3"}`}>
        <BackButton onClick={onBack} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-black text-slate-900">{t ? t.name || t.email : "…"}</p>
          <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">{t?.channel === "whatsapp" && <WaIcon className="h-3.5 w-3.5" />}{t?.email}</p>
        </div>
      </header>

      {b && !kb && (
        <div className="mt-3 flex shrink-0 items-stretch gap-2">
        <button type="button" onClick={() => onGoBooking(b)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5 text-left shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><FiCalendar className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5"><span className="truncate text-sm font-bold text-slate-800">{b.tourName}</span><SourceChip source={b.source} /></span>
            <span className="block text-xs text-slate-500">{dayLabel(b.date)} · {clock(b.time)} · {b.pax} persona{b.pax === 1 ? "" : "s"}{b.cancelled ? " · Cancelada" : ""}</span>
          </span>
          <span className="text-xs font-semibold text-emerald-700">Ver</span>
        </button>
        {/* Acciones rápidas (fotos, pago): dejan el texto listo en la caja para revisarlo y enviarlo. */}
        <button type="button" onClick={() => setPaySheet(true)} aria-label="Acciones rápidas"
          className="grid w-14 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-600 shadow-sm ring-1 ring-amber-200 transition hover:bg-amber-100 active:scale-[0.97] cursor-pointer">
          {photosBusy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-amber-200 border-t-amber-600" /> : <FiZap className="h-5 w-5" />}
        </button>
        </div>
      )}
      {paySheet && b && (
        <PayQuickSheet booking={b} es={spanish} onClose={() => setPaySheet(false)}
          onPhotos={b.tourId ? () => { setPaySheet(false); void sharePhotos(); } : null}
          onText={(msg) => { setText((v) => (v.trim() ? `${v.trimEnd()}\n\n${msg}` : msg)); setPaySheet(false); }} />
      )}
      {t && !b && !kb && <p className="mt-3 shrink-0 rounded-2xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-500">Esta conversación no está unida a ninguna reserva.</p>}

      <div ref={scrollRef} onScroll={(e) => { const el = e.currentTarget; abajo.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
        className="-mx-4 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        {!data && !error && [0, 1].map((i) => <div key={i} className={`h-20 w-3/4 animate-pulse rounded-2xl bg-slate-200/70 ${i ? "ml-auto" : ""}`} />)}
        {data && data.messages.length === 0 && data.thread.email && (
          <div className="px-6 py-10 text-center">
            <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><FiMail className="h-6 w-6" /></span>
            <p className="font-semibold text-slate-700">Escríbele a {data.thread.name || "este cliente"}</p>
            <p className="mt-1 text-sm text-slate-400">Le llega como correo{data.thread.booking?.relay ? ` y lo ve en la app de ${data.thread.booking.source === "gyg" ? "GetYourGuide" : "Viator"}` : ""}.</p>
          </div>
        )}
        {data?.messages.map((m) => {
          const out = m.direction === "out";
          // Correo automático: solo una línea en el chat.
          if (m.auto) {
            return (
              <div key={m.id} className="flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                  <FiMail className="h-3.5 w-3.5" /> {AUTO_LABEL[m.auto] || "Se envió un correo automático"} · {whenLong(m.sentAt)}
                </span>
              </div>
            );
          }
          const trOpen = openTr.has(m.id);
          return (
            <div key={m.id} className={`flex flex-col ${out ? "items-end" : "items-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm ${out ? "rounded-br-md bg-emerald-600 text-white" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200"}`}>
                {m.images?.length > 0 && (
                  <div className={`mb-1.5 grid gap-1 ${m.images.length > 1 ? "grid-cols-2" : ""}`}>
                    {m.images.map((src, i) => (
                      <a key={i} href={src} target="_blank" rel="noreferrer">
                        <img src={src} alt={`Foto ${i + 1}`} loading="lazy" className="aspect-square w-full rounded-xl object-cover object-top" />
                      </a>
                    ))}
                  </div>
                )}
                {m.media?.length > 0 && <MediaList media={m.media} out={out} />}
                {(m.body || (!m.images?.length && !m.media?.length)) && (
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.body || <span className="italic opacity-70">(sin texto)</span>}</p>
                )}
                {trOpen && m.translation && (
                  <div className={`mt-2 border-t pt-1.5 ${out ? "border-white/25" : "border-slate-200"}`}>
                    <p className={`mb-1 text-[11px] font-bold uppercase tracking-wide ${out ? "text-emerald-100" : "text-violet-600"}`}>En español</p>
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.translation}</p>
                  </div>
                )}
                {m.attachments > (m.images?.length || 0) && (
                  <p className={`mt-1.5 inline-flex items-center gap-1 text-xs ${out ? "text-emerald-100" : "text-slate-500"}`}>
                    <FiPaperclip className="h-3 w-3" /> {m.attachments - (m.images?.length || 0)} adjunto{m.attachments - (m.images?.length || 0) === 1 ? "" : "s"} · ábrelo en Gmail
                  </p>
                )}
                <div className={`mt-1 flex items-center justify-between gap-3 text-[11px] ${out ? "text-emerald-100" : "text-slate-400"}`}>
                  <span>{out && m.sentBy ? `${m.sentBy} · ` : ""}{whenLong(m.sentAt)}</span>
                  {m.translation && (
                    <button type="button" onClick={() => setOpenTr((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })}
                      aria-label={trOpen ? "Ocultar traducción" : "Ver en español"} aria-expanded={trOpen}
                      className={`-m-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full transition cursor-pointer ${trOpen ? (out ? "bg-white/20 text-white" : "bg-violet-100 text-violet-700") : (out ? "text-emerald-100 hover:bg-white/15" : "text-violet-600 hover:bg-violet-50")}`}>
                      <FiGlobe className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              <Reactions r={m.reactions} out={out} />
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className={`-mx-4 shrink-0 border-t border-slate-200 bg-slate-50 px-4 ${kb ? "pt-2 pb-1" : "pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"}`}>
        {error && <p role="alert" className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {photos.length > 0 && (
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {photos.map((p, i) => (
              <div key={i} className="relative shrink-0">
                <img src={p.thumb} alt={`Foto ${i + 1}`} className="h-16 w-16 rounded-xl object-cover ring-1 ring-slate-200" />
                <button type="button" onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))} aria-label="Quitar foto"
                  className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-white shadow cursor-pointer">
                  <FiX className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        {useAi && draft && (
          <div className="mb-2 rounded-2xl bg-violet-50 px-3.5 py-2.5 ring-1 ring-violet-200">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-violet-700">
              <FiGlobe className="h-3.5 w-3.5" />
              {plain ? "Se envía tal cual lo escribiste"
                : ready ? (prep.action === "translated" ? `Así se envía · traducido al ${prep.target === "es" ? "español" : "inglés"}` : "Así se envía · ortografía revisada")
                : prep?.error ? "No se pudo revisar"
                : "Revisando…"}
            </div>
            {plain ? null
              : ready ? <p className={`${kb ? "max-h-24" : "max-h-40"} overflow-y-auto whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-800`}>{prep.final}</p>
              : prep?.error ? <p className="text-sm text-red-700">{prep.error} Se enviará como lo escribiste.</p>
              : <span className="block h-4 w-3/4 animate-pulse rounded bg-violet-200/70" />}
            <button type="button" onClick={() => setPlain((v) => !v)}
              className="mt-1.5 text-xs font-semibold text-violet-700 underline-offset-2 hover:underline cursor-pointer">
              {plain ? "Volver a revisar con IA" : "Enviar como lo escribí"}
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => { addPhotos(e.target.files || []); e.target.value = ""; }} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={photos.length >= 6} aria-label="Agregar fotos"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-40 cursor-pointer">
            <FiImage className="h-5 w-5" />
          </button>
          <textarea rows={Math.min(6, Math.max(1, text.split("\n").length))} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={data?.ai ? "Escribe en español o en inglés…" : "Escribe una respuesta…"} aria-label="Respuesta"
            className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl bg-white px-3.5 py-2.5 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          {wa && id && !draft && !photos.length
            ? <VoiceButton disabled={sending} onSend={sendAudio} onError={setError} />
            : <button type="button" onClick={send} disabled={(!draft && !photos.length) || sending || waiting} aria-label="Enviar"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-40 cursor-pointer">
            {sending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <FiSend className="h-4 w-4" />}
          </button>}
        </div>
        {!kb && <p className="mt-1.5 text-center text-[11px] text-slate-400">{wa ? "Le llega por WhatsApp desde el número de Nature Tours." : "Le llega como correo desde el Gmail de Nature Tours."}</p>}
      </div>
    </div>
  );
}

// ─── Nuevo mensaje ────────────────────────────────────────────────────────────
function NewMessage({ onBack, onSent }) {
  const [f, setF] = useState({ to: "", subject: "", body: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputCls = "h-11 w-full rounded-xl bg-white px-3 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500";

  async function send() {
    if (!f.to.trim() || !f.body.trim()) return setError("Falta el correo o el mensaje");
    setBusy(true); setError("");
    try {
      const r = await mailCompose({ to: f.to.trim(), subject: f.subject.trim(), body: f.body.trim() });
      onSent(r.threadId);
    } catch (e) { setError(e.message); setBusy(false); }
  }

  return (
    <>
      <header className="flex items-center gap-3 py-4">
        <BackButton onClick={onBack} />
        <h1 className="text-2xl font-black text-slate-900">Nuevo mensaje</h1>
      </header>
      <div className="space-y-3">
        <input className={inputCls} type="email" inputMode="email" autoCapitalize="off" autoCorrect="off" placeholder="Para: correo@cliente.com"
          value={f.to} onChange={(e) => setF((x) => ({ ...x, to: e.target.value }))} />
        <input className={inputCls} placeholder="Asunto" value={f.subject} onChange={(e) => setF((x) => ({ ...x, subject: e.target.value }))} />
        <textarea rows={8} placeholder="Escribe el mensaje…" value={f.body} onChange={(e) => setF((x) => ({ ...x, body: e.target.value }))}
          className="w-full resize-none rounded-xl bg-white px-3 py-2.5 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button type="button" onClick={send} disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer">
          <FiSend className="h-4 w-4" /> {busy ? "Enviando…" : "Enviar"}
        </button>
        <p className="text-center text-xs text-slate-400">Para escribirle a un cliente con reserva, también puedes tocar "Contactar" en su reserva.</p>
      </div>
    </>
  );
}

// ─── Página ───────────────────────────────────────────────────────────────────
export default function MensajesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [ok, setOk] = useState(false);
  const openId = params.get("c");
  const bookingParam = params.get("reserva");
  const openThread = useCallback((tid) => setParams({ c: tid }, { replace: true }), [setParams]);
  const isNew = params.get("nuevo") === "1";

  useEffect(() => {
    guideMe()
      .then((r) => { if (r.guide?.canMail) setOk(true); else navigate("/asistencia", { replace: true }); })
      .catch(() => navigate("/asistencia", { replace: true }));
  }, [navigate]);

  if (!ok) {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-50">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600" />
      </div>
    );
  }

  const toList = () => setParams({}, { replace: false });

  return (
    <Shell>
      {openId || bookingParam ? (
        <Conversation key={openId || `b-${bookingParam}`} id={openId} bookingId={bookingParam} onBack={!openId ? () => navigate(-1) : toList} onOpened={openThread}
          onGoBooking={(b) => navigate(`/asistencia?fecha=${b.date}&reserva=${b.id}`)} />
      ) : isNew ? (
        <NewMessage onBack={toList} onSent={(id) => setParams({ c: id }, { replace: true })} />
      ) : (
        <Inbox onOpen={(id) => setParams({ c: id })} onNew={() => setParams({ nuevo: "1" })} onBack={() => navigate("/asistencia")} />
      )}
    </Shell>
  );
}
