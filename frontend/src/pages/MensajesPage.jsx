// Bandeja de mensajes (/asistencia/mensajes): conversaciones por correo con
// los clientes. Solo para quien tiene el permiso (Josué y Andrés).
// ?c=<id> abre una conversación; "Nuevo" escribe a cualquier correo.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FiArrowLeft, FiEdit, FiMail, FiPaperclip, FiSearch, FiSend, FiCalendar, FiImage, FiX } from "react-icons/fi";
import SourceChip from "../components/SourceChip";
import { guideMe, mailCompose, mailContact, mailReply, mailThread, mailThreads } from "../../services/guide.api";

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
function whenLong(iso) {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${d.toLocaleTimeString("es-CR", { hour: "numeric", minute: "2-digit" })}`;
}
const initials = (s = "") => s.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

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
function Inbox({ onOpen, onNew, onBack }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState({ term: null, threads: [] });
  const term = q.trim();

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      mailThreads(term)
        .then((r) => { if (alive) setState({ term, threads: r.threads || [] }); })
        .catch(() => { if (alive) setState({ term, threads: [] }); });
    }, term ? 250 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [term]);

  const loading = state.term !== term;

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
            <button key={t.id} type="button" onClick={() => onOpen(t.id)}
              className="flex w-full items-start gap-3 border-t border-slate-100 px-4 py-3.5 text-left transition first:border-t-0 hover:bg-slate-50 cursor-pointer">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-black ${t.unread ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500"}`}>
                {initials(t.name || t.email)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={`min-w-0 flex-1 truncate ${t.unread ? "font-black text-slate-900" : "font-semibold text-slate-800"}`}>{t.name || t.email}</span>
                  <span className={`shrink-0 text-xs ${t.unread ? "font-bold text-emerald-700" : "text-slate-400"}`}>{whenShort(t.lastAt)}</span>
                </span>
                <span className="mt-1 flex items-center gap-1.5 whitespace-nowrap">
                  {t.booking ? (
                    <>
                      <SourceChip source={t.booking.source} />
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                        <FiCalendar className="h-3 w-3 text-slate-400" />
                        {dayLabel(t.booking.date)}{t.booking.time ? ` · ${clock(t.booking.time)}` : ""}
                      </span>
                    </>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">Sin reserva</span>
                  )}
                </span>
                <span className={`mt-1 line-clamp-1 text-sm ${t.unread ? "text-slate-700" : "text-slate-400"}`}>
                  {t.lastDirection === "out" && <span className="font-semibold text-slate-500">Tú: </span>}
                  {t.snippet || "—"}
                </span>
              </span>
              {t.unread > 0 && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" aria-label="Sin leer" />}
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
  const [data, setData] = useState(null);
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
    if (id) return mailThread(id).then(setData).catch((e) => setError(e.message));
    return mailContact(bookingId)
      .then((r) => {
        if (r.threadId) { onOpened(r.threadId); return; }
        const c = r.contact;
        if (!c.email) { setError("Este cliente no tiene correo. Agrégalo en \"Contactar\" de su reserva."); }
        setData({ thread: { name: c.name, email: c.email, booking: c }, messages: [] });
      })
      .catch((e) => setError(e.message));
  }, [id, bookingId, onOpened]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [data]);

  async function send() {
    const body = text.trim();
    if ((!body && !photos.length) || sending) return;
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
      await load();
    } catch (e) { setError(e.message); } finally { setSending(false); }
  }

  const t = data?.thread;
  const b = t?.booking;

  return (
    <>
      <header className="sticky top-[env(safe-area-inset-top)] z-30 -mx-4 flex items-center gap-3 border-b border-slate-200 bg-slate-50/95 px-4 py-3">
        <BackButton onClick={onBack} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-black text-slate-900">{t ? t.name || t.email : "…"}</p>
          <p className="truncate text-xs text-slate-500">{t?.email}</p>
        </div>
      </header>

      {b && (
        <button type="button" onClick={() => onGoBooking(b)}
          className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5 text-left shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><FiCalendar className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5"><span className="truncate text-sm font-bold text-slate-800">{b.tourName}</span><SourceChip source={b.source} /></span>
            <span className="block text-xs text-slate-500">{dayLabel(b.date)} · {clock(b.time)} · {b.pax} persona{b.pax === 1 ? "" : "s"}{b.cancelled ? " · Cancelada" : ""}</span>
          </span>
          <span className="text-xs font-semibold text-emerald-700">Ver</span>
        </button>
      )}
      {t && !b && <p className="mt-3 rounded-2xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-500">Esta conversación no está unida a ninguna reserva.</p>}

      <div className="flex-1 space-y-3 py-4">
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
          return (
            <div key={m.id} className={`flex ${out ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm ${out ? "rounded-br-md bg-emerald-600 text-white" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200"}`}>
                {m.images?.length > 0 && (
                  <div className={`mb-1.5 grid gap-1 ${m.images.length > 1 ? "grid-cols-2" : ""}`}>
                    {m.images.map((src, i) => (
                      <a key={i} href={src} target="_blank" rel="noreferrer">
                        <img src={src} alt={`Foto ${i + 1}`} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
                      </a>
                    ))}
                  </div>
                )}
                {(m.body || !m.images?.length) && (
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.body || <span className="italic opacity-70">(sin texto)</span>}</p>
                )}
                {m.attachments > (m.images?.length || 0) && (
                  <p className={`mt-1.5 inline-flex items-center gap-1 text-xs ${out ? "text-emerald-100" : "text-slate-500"}`}>
                    <FiPaperclip className="h-3 w-3" /> {m.attachments - (m.images?.length || 0)} adjunto{m.attachments - (m.images?.length || 0) === 1 ? "" : "s"} · ábrelo en Gmail
                  </p>
                )}
                <p className={`mt-1 text-[11px] ${out ? "text-emerald-100" : "text-slate-400"}`}>
                  {out && m.sentBy ? `${m.sentBy} · ` : ""}{whenLong(m.sentAt)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-0 -mx-4 border-t border-slate-200 bg-slate-50/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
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
        <div className="flex items-end gap-2">
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => { addPhotos(e.target.files || []); e.target.value = ""; }} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={photos.length >= 6} aria-label="Agregar fotos"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 disabled:opacity-40 cursor-pointer">
            <FiImage className="h-5 w-5" />
          </button>
          <textarea rows={Math.min(6, Math.max(1, text.split("\n").length))} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Escribe una respuesta…" aria-label="Respuesta"
            className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl bg-white px-3.5 py-2.5 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          <button type="button" onClick={send} disabled={(!text.trim() && !photos.length) || sending} aria-label="Enviar"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-40 cursor-pointer">
            {sending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <FiSend className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-1.5 text-center text-[11px] text-slate-400">Le llega como correo desde el Gmail de Nature Tours.</p>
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
