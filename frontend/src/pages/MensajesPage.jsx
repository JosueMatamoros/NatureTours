// Bandeja de mensajes (/asistencia/mensajes): conversaciones por correo con
// los clientes. Solo para quien tiene el permiso (Josué y Andrés).
// ?c=<id> abre una conversación; "Nuevo" escribe a cualquier correo.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FiAlertCircle, FiArrowLeft, FiCheck, FiEdit, FiGlobe, FiMail, FiPaperclip, FiSearch, FiSend, FiCalendar, FiImage, FiX } from "react-icons/fi";
import SourceChip from "../components/SourceChip";
import { guideMe, mailCompose, mailAssist, mailContact, mailFlag, mailMarkDone, mailTranslate, mailReply, mailThread, mailThreads } from "../../services/guide.api";

// Correos que manda el sistema solo: en el chat se ven como una línea.
const AUTO_LABEL = {
  reminder: "Se envió recordatorio del tour",
  review: "Se envió correo para pedir reseña",
  confirmation: "Se envió confirmación de la reserva",
  payment: "Se envió recibo de pago",
  checkout: "Se envió aviso de pago pendiente",
};
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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

const timeOf = (iso) => new Date(iso).toLocaleTimeString("es-CR", { hour: "numeric", minute: "2-digit" });
const dayKey = (iso) => new Date(iso).toDateString();
function dayTitle(iso) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Hoy";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Ayer";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ""}`;
}
const initialsOf = (s = "") => s.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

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

  const loading = state.term !== term;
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
          <p className="text-xs font-medium text-slate-400">Correos de clientes</p>
        </div>
        <button type="button" onClick={onNew}
          className="inline-flex h-11 items-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm shadow-emerald-600/30 hover:bg-emerald-700 cursor-pointer">
          <FiEdit className="h-4 w-4" /> Nuevo
        </button>
      </header>
      <p className="-mt-2 mb-3 flex items-center gap-1 text-xs text-slate-400"><FiAlertCircle className="h-3.5 w-3.5 text-amber-600" /> hay que hacer algo</p>
      {hint && <div role="status" className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] z-50 mx-auto w-max rounded-full bg-slate-900 px-4 py-2 text-sm font-bold text-white shadow-lg">{hint}</div>}

      <div className="relative mb-3">
        <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, correo o código"
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label="Buscar conversaciones"
          className="h-11 w-full rounded-xl bg-white pl-10 pr-3 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
      </div>

      <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        {loading && state.term === null ? (
          [0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3 border-t border-slate-100 px-4 py-3.5 first:border-t-0">
              <span className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-slate-100" />
              <span className="flex-1 space-y-2 py-1"><span className="block h-3.5 w-1/2 animate-pulse rounded bg-slate-100" /><span className="block h-3 w-4/5 animate-pulse rounded bg-slate-100" /></span>
            </div>
          ))
        ) : state.threads.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><FiMail className="h-6 w-6" /></span>
            <p className="font-semibold text-slate-700">{term ? "Sin resultados" : "Aún no hay mensajes"}</p>
            {!term && <p className="mt-1 text-sm text-slate-400">Los correos que escriban los clientes van a aparecer aquí.</p>}
          </div>
        ) : (
          state.threads.map((t) => (
            <button key={t.id} type="button"
              onClick={() => { if (press.current.fired) { press.current.fired = false; return; } onOpen(t.id); }}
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
                  <span className={`min-w-0 truncate ${t.unread ? "font-black text-slate-900" : "font-semibold text-slate-800"}`}>{t.name || t.email}</span>
                  {t.booking
                    ? <SourceChip source={t.booking.source} />
                    : <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">Sin reserva</span>}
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

// ─── Conversación ─────────────────────────────────────────────────────────────
// Con `id`: conversación existente. Con `bookingId` (desde "Contactar" en una
// reserva sin conversación): chat vacío; el primer mensaje la crea.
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
        setData((d) => ({ ...d, messages: d.messages.map((m) => (m.translation != null ? m : { ...m, translation: r.translations[m.id] ?? "" })) }));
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
  useEffect(() => {
    if (!data?.ai || !draft || plain) { setPrep(null); return; }
    let alive = true;
    setPrep((p) => (p?.original === draft && !p.error ? p : { original: draft, loading: true }));
    const t = setTimeout(() => {
      mailAssist(draft, id)
        .then((r) => { if (alive) setPrep({ ...r, original: draft }); })
        .catch((e) => { if (alive) setPrep({ original: draft, error: e.message }); });
    }, 1200);
    return () => { alive = false; clearTimeout(t); };
  }, [draft, data?.ai, id, plain]);
  const ready = prep && prep.original === draft && prep.final;
  const waiting = !!(data?.ai && draft && !plain && !ready && !prep?.error);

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

  const toggleTr = (mid) => setOpenTr((s) => { const n = new Set(s); if (n.has(mid)) n.delete(mid); else n.add(mid); return n; });
  const name = t ? t.name || t.email : "…";

  return (
    <>
      {/* Encabezado estilo WhatsApp: volver, avatar, nombre y la reserva */}
      <header className="sticky top-[env(safe-area-inset-top)] z-30 -mx-4 flex items-center gap-2.5 bg-white px-2 py-2 shadow-sm">
        <button type="button" onClick={onBack} aria-label="Volver"
          className="grid h-10 w-9 shrink-0 place-items-center rounded-full text-slate-700 hover:bg-slate-100 cursor-pointer">
          <FiArrowLeft className="h-6 w-6" />
        </button>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-black text-emerald-800">{initialsOf(name)}</span>
        <button type="button" disabled={!b} onClick={() => b && onGoBooking(b)} className="min-w-0 flex-1 text-left cursor-pointer disabled:cursor-default">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-bold text-slate-900">{name}</span>
            {b && <SourceChip source={b.source} />}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {b ? `${dayLabel(b.date)} · ${clock(b.time)} · ${b.pax} persona${b.pax === 1 ? "" : "s"}${b.cancelled ? " · Cancelada" : ""}` : t ? "Sin reserva" : ""}
          </span>
        </button>
        {id && t?.pending && (
          <button type="button"
            onClick={() => mailMarkDone(id).then(() => setData((d) => ({ ...d, thread: { ...d.thread, pending: false } }))).catch((e) => setError(e.message))}
            className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 cursor-pointer active:scale-95">
            <FiCheck className="h-4 w-4" /> Respondido
          </button>
        )}
      </header>

      {/* Mensajes sobre fondo de chat */}
      <div className="-mx-4 flex-1 space-y-1.5 bg-[#efeae2] px-3 py-3"
        style={{ backgroundImage: "radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1px)", backgroundSize: "18px 18px" }}>
        {!data && !error && [0, 1].map((i) => <div key={i} className={`h-16 w-3/4 animate-pulse rounded-lg bg-white/70 ${i ? "ml-auto" : ""}`} />)}
        {data && data.messages.length === 0 && data.thread.email && (
          <div className="mx-auto mt-6 max-w-xs rounded-lg bg-[#fff5c4] px-4 py-3 text-center text-sm text-slate-700 shadow-sm">
            Escríbele a {data.thread.name || "este cliente"}. Le llega como correo{data.thread.booking?.relay ? ` y lo ve en la app de ${data.thread.booking.source === "gyg" ? "GetYourGuide" : "Viator"}` : ""}.
          </div>
        )}
        {data?.messages.map((m, i) => {
          const out = m.direction === "out";
          const prev = data.messages[i - 1];
          const newDay = !prev || dayKey(prev.sentAt) !== dayKey(m.sentAt);
          const firstOfRun = newDay || !prev || prev.direction !== m.direction || !!prev.auto;
          const sep = newDay && (
            <div className="sticky top-[calc(env(safe-area-inset-top)+3.75rem)] z-10 flex justify-center py-1.5">
              <span className="rounded-lg bg-white/95 px-3 py-1 text-xs font-semibold text-slate-500 shadow-sm">{dayTitle(m.sentAt)}</span>
            </div>
          );
          // Correo automático: solo una línea en el chat.
          if (m.auto) {
            return (
              <React.Fragment key={m.id}>
                {sep}
                <div className="flex justify-center py-1">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#fff5c4] px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
                    <FiMail className="h-3.5 w-3.5" /> {AUTO_LABEL[m.auto] || "Se envió un correo automático"} · {timeOf(m.sentAt)}
                  </span>
                </div>
              </React.Fragment>
            );
          }
          const trOpen = openTr.has(m.id);
          return (
            <React.Fragment key={m.id}>
              {sep}
              <div className={`flex ${out ? "justify-end" : "justify-start"} ${firstOfRun ? "pt-1.5" : ""}`}>
                <div className={`relative max-w-[82%] rounded-lg px-2.5 pb-1.5 pt-1.5 text-slate-900 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)] ${out ? "bg-[#d9fdd3]" : "bg-white"} ${firstOfRun ? (out ? "rounded-tr-none" : "rounded-tl-none") : ""}`}>
                  {/* "colita" de la burbuja, como WhatsApp */}
                  {firstOfRun && (
                    <span aria-hidden className={`absolute top-0 h-3 w-2 ${out ? "-right-2 bg-[#d9fdd3]" : "-left-2 bg-white"}`}
                      style={{ clipPath: out ? "polygon(0 0, 100% 0, 0 100%)" : "polygon(0 0, 100% 0, 100% 100%)" }} />
                  )}
                  {out && m.sentBy && firstOfRun && <p className="mb-0.5 text-xs font-bold text-emerald-700">{m.sentBy}</p>}
                  {m.images?.length > 0 && (
                    <div className={`mb-1 grid gap-1 ${m.images.length > 1 ? "grid-cols-2" : ""}`}>
                      {m.images.map((src, k) => (
                        <a key={k} href={src} target="_blank" rel="noreferrer">
                          <img src={src} alt={`Foto ${k + 1}`} loading="lazy" className="aspect-square w-full rounded-md object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                  {(m.body || !m.images?.length) && (
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.body || <span className="italic text-slate-500">(sin texto)</span>}</p>
                  )}
                  {trOpen && m.translation && (
                    <div className="mt-1.5 rounded-md border-l-4 border-violet-400 bg-black/[0.04] px-2 py-1">
                      <p className="text-[11px] font-bold text-violet-700">En español</p>
                      <p className="whitespace-pre-wrap break-words text-sm leading-snug text-slate-700">{m.translation}</p>
                    </div>
                  )}
                  {m.attachments > (m.images?.length || 0) && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                      <FiPaperclip className="h-3 w-3" /> {m.attachments - (m.images?.length || 0)} adjunto{m.attachments - (m.images?.length || 0) === 1 ? "" : "s"} · ábrelo en Gmail
                    </p>
                  )}
                  <div className="-mb-0.5 mt-0.5 flex items-center justify-end gap-1.5 text-[11px] text-slate-500">
                    {m.translation && (
                      <button type="button" onClick={() => toggleTr(m.id)} aria-label={trOpen ? "Ocultar traducción" : "Ver en español"} aria-expanded={trOpen}
                        className={`-my-1 grid h-7 w-7 place-items-center rounded-full transition cursor-pointer ${trOpen ? "bg-violet-100 text-violet-700" : "text-violet-600 hover:bg-black/5"}`}>
                        <FiGlobe className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span>{timeOf(m.sentAt)}</span>
                    {out && <FiCheck className="h-3.5 w-3.5 text-sky-500" aria-label="Enviado" />}
                  </div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Barra para escribir estilo WhatsApp */}
      <div className="sticky bottom-0 -mx-4 bg-[#f0f2f5] px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        {error && <p role="alert" className="mx-1 mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {photos.length > 0 && (
          <div className="mb-2 flex gap-2 overflow-x-auto px-1 pb-1">
            {photos.map((p, k) => (
              <div key={k} className="relative shrink-0">
                <img src={p.thumb} alt={`Foto ${k + 1}`} className="h-16 w-16 rounded-lg object-cover" />
                <button type="button" onClick={() => setPhotos((l) => l.filter((_, j) => j !== k))} aria-label="Quitar foto"
                  className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-white shadow cursor-pointer">
                  <FiX className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        {/* Cómo va a salir (IA): como la "respuesta citada" de WhatsApp */}
        {data?.ai && draft && (
          <div className="mx-1 mb-1.5 flex items-start gap-2 rounded-lg border-l-4 border-violet-500 bg-white px-3 py-2 shadow-sm">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-xs font-bold text-violet-700">
                <FiGlobe className="h-3.5 w-3.5" />
                {plain ? "Se envía como lo escribiste"
                  : ready ? (prep.action === "translated" ? `Se envía en ${prep.target === "es" ? "español" : "inglés"}` : "Ortografía revisada")
                  : prep?.error ? "No se pudo revisar: se envía como lo escribiste"
                  : "Revisando…"}
              </p>
              {!plain && (ready
                ? <p className="mt-0.5 max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-snug text-slate-700">{prep.final}</p>
                : !prep?.error && <span className="mt-1 block h-3.5 w-3/4 animate-pulse rounded bg-slate-200" />)}
            </div>
            <button type="button" onClick={() => setPlain((v) => !v)}
              aria-label={plain ? "Volver a usar la IA" : "Enviar como lo escribí"}
              className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer">
              {plain ? "Usar IA" : <FiX className="h-4 w-4" />}
            </button>
          </div>
        )}
        <div className="flex items-end gap-1.5">
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => { addPhotos(e.target.files || []); e.target.value = ""; }} />
          <div className="flex min-h-11 flex-1 items-end rounded-3xl bg-white pl-1 shadow-sm">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={photos.length >= 6} aria-label="Agregar fotos"
              className="grid h-11 w-10 shrink-0 place-items-center text-slate-500 transition hover:text-slate-700 disabled:opacity-40 cursor-pointer">
              <FiImage className="h-5 w-5" />
            </button>
            <textarea rows={Math.min(6, Math.max(1, text.split("\n").length))} value={text} onChange={(e) => setText(e.target.value)}
              placeholder="Mensaje" aria-label="Respuesta"
              className="max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none" />
          </div>
          <button type="button" onClick={send} disabled={(!draft && !photos.length) || sending || waiting} aria-label="Enviar"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#00a884] text-white shadow-sm transition hover:bg-[#008f6f] disabled:opacity-50 cursor-pointer">
            {sending || waiting ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <FiSend className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </>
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
