// Fotos del tour (/fotos/:token): la abren los clientes con el QR del guía o
// con el link del correo. Ven, suben, guardan y borran fotos (sin escoger grupo).
// Se borra todo a los 3 días.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ZoomImage from "../components/albums/ZoomImage";
import { useParams } from "react-router-dom";
import { FiCamera, FiCheck, FiChevronLeft, FiChevronRight, FiDownload, FiLock, FiTrash2, FiX } from "react-icons/fi";
import { deleteAlbumPhoto, getAlbum, uploadAlbumPhotos } from "../../services/albums.api";
import { getGuideToken } from "../../services/guide.api";

const ES = typeof navigator !== "undefined" && /^es\b/i.test(navigator.language || "");
const L = ES ? {
  title: "Fotos de tu tour", privTitle: "Álbum privado de tu tour", privDel: "Solo lo ven las personas de este tour. Las fotos se borran solas el", who: "¿De qué grupo eres?",
  whoNote: "Así sabemos quién subió cada foto.", skip: "Prefiero no decir", guide: "Soy el guía",
  add: "Subir fotos", uploading: (d, t) => `Subiendo ${d} de ${t}…`, upNote: "No cierres esta página hasta que termine.", upTitle: (t) => `Subiendo ${t} foto${t === 1 ? "" : "s"}`, loadingPhoto: "Cargando…", empty: "Todavía no hay fotos",
  emptyNote: "Toca «Subir fotos» para compartir las tuyas con el grupo.", saveAll: (n) => `Guardar todas (${n})`,
  preparing: (d, t) => `Preparando ${d} de ${t}…`, ready: (n) => `¡Listas! Guardar ${n} fotos`, save: "Guardar", saved: "Guardada", savedAll: (n) => `${n} fotos guardadas`,
  del: "Borrar", delAsk: "¿Borrar esta foto para todos?", yes: "Sí, borrar", no: "Cancelar", by: "Subida por",
  gone: "Este álbum ya se borró", goneNote: "Las fotos se guardan solo 3 días después del tour.",
  notFound: "No encontramos este álbum", failed: (n) => `${n} foto(s) no se pudieron subir`, change: "Cambiar",
  locale: "es-CR", people: (n) => `${n} persona${n === 1 ? "" : "s"}`,
} : {
  title: "Your tour photos", privTitle: "Private album for your tour", privDel: "Only people on this tour can see it. Photos are deleted automatically on", who: "Which group are you with?",
  whoNote: "So we know who shared each photo.", skip: "Rather not say", guide: "I'm the guide",
  add: "Add photos", uploading: (d, t) => `Uploading ${d} of ${t}…`, upNote: "Keep this page open until it finishes.", upTitle: (t) => `Uploading ${t} photo${t === 1 ? "" : "s"}`, loadingPhoto: "Loading…", empty: "No photos yet",
  emptyNote: "Tap “Add photos” to share yours with the group.", saveAll: (n) => `Save all (${n})`,
  preparing: (d, t) => `Preparing ${d} of ${t}…`, ready: (n) => `Ready! Save ${n} photos`, save: "Save", saved: "Saved", savedAll: (n) => `${n} photos saved`,
  del: "Delete", delAsk: "Delete this photo for everyone?", yes: "Yes, delete", no: "Cancel", by: "Shared by",
  gone: "This album has been deleted", goneNote: "Photos are kept for 3 days after the tour.",
  notFound: "We couldn't find this album", failed: (n) => `${n} photo(s) couldn't be uploaded`, change: "Change",
  locale: "en-US", people: (n) => `${n} ${n === 1 ? "person" : "people"}`,
};

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
};
const fmtDay = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString(L.locale, { weekday: "long", day: "numeric", month: "long" });
const fmtTime = (hm) => new Date(`2000-01-01T${hm}:00`).toLocaleTimeString(L.locale, { hour: "numeric", minute: "2-digit" });

// Descarga las fotos como archivos; en el celular se guardan con "Compartir"
// (la hoja del sistema permite "Guardar imagen" en la galería).
async function toFiles(photos, onStep) {
  const out = [];
  for (let i = 0; i < photos.length; i++) {
    const b = await (await fetch(photos[i].download, { cache: "no-store" })).blob();
    out.push(new File([b], `nature-tours-${String(i + 1).padStart(3, "0")}.jpg`, { type: "image/jpeg" }));
    onStep?.(i + 1, photos.length);
  }
  return out;
}
async function saveFiles(files, photos) {
  if (navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return true; } catch (e) { if (e?.name === "AbortError") return false; }
  }
  photos.forEach((p, i) => setTimeout(() => {
    const a = document.createElement("a");
    a.href = p.download; a.rel = "noreferrer"; document.body.appendChild(a); a.click(); a.remove();
  }, i * 400));
  return true;
}

export default function FotosPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const isGuide = !!getGuideToken();
  const byKey = `nt_album_by_${token}`;
  // Ya no se pregunta el grupo: el guía queda como «Guía»; quien ya lo había escogido, igual.
  const by = isGuide ? "Guía" : store.get(byKey) || null;
  const [up, setUp] = useState(null); // { done, total, items: [{ src, state: "up" | "ok" | "err" }] }
  const [notice, setNotice] = useState("");
  const [viewer, setViewer] = useState(null); // índice abierto
  // Guardar todas: las preparadas se quedan listas (no se vuelven a preparar) mientras
  // no cambien las fotos del álbum. ids = firma de las fotos preparadas.
  const [bulk, setBulk] = useState(null); // { done, total, files, ids, saved }
  const [savedIds, setSavedIds] = useState(() => new Set());
  const markSaved = useCallback((ids) => setSavedIds((s) => new Set([...s, ...ids])), []);
  const fileRef = useRef(null);

  const load = useCallback(() => getAlbum(token).then(setData).catch((e) => setError(e)), [token]);
  useEffect(() => { load(); }, [load]);
  // Se refresca cada 20 s (fotos que van subiendo los demás).
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible" && !up) load(); }, 20000);
    return () => clearInterval(t);
  }, [load, up]);

  const photos = useMemo(() => data?.photos || [], [data]);
  const a = data?.album;

  // Al volver del selector de fotos se ve al instante qué se está subiendo: un
  // aviso con barra arriba y cada foto en la galería con su rueda hasta que entra.
  async function onFiles(list) {
    if (!list.length) return;
    setNotice("");
    const items = list.map((f) => ({ src: URL.createObjectURL(f), state: "up" }));
    setUp({ done: 0, total: list.length, items });
    window.scrollTo({ top: 0, behavior: "smooth" });
    try {
      const r = await uploadAlbumPhotos(token, list, by, (done, total, i, ok) => setUp((u) => u && ({
        ...u, done, total,
        items: i == null ? u.items : u.items.map((it, j) => (j === i ? { ...it, state: ok ? "ok" : "err" } : it)),
      })));
      if (r.failed) setNotice(L.failed(r.failed));
    } catch (e) { setNotice(e.message); }
    await load();
    items.forEach((it) => URL.revokeObjectURL(it.src));
    setUp(null);
  }

  const photoIds = photos.map((p) => p.id).join(",");
  const ready = bulk?.files && bulk.ids === photoIds ? bulk : null;
  async function prepareAll() {
    const list = photos;
    setBulk({ done: 0, total: list.length, files: null });
    try {
      const files = await toFiles(list, (done, total) => setBulk((b) => ({ ...b, done, total })));
      setBulk({ done: files.length, total: files.length, files, ids: list.map((p) => p.id).join(","), saved: false });
    } catch { setBulk(null); setNotice("Error"); }
  }
  async function saveReady() {
    if (await saveFiles(ready.files, photos)) {
      setBulk((b) => ({ ...b, saved: true }));
      markSaved(photos.map((p) => p.id));
    }
  }

  if (error) {
    const gone = error.status === 410;
    return (
      <Screen>
        <div className="mt-24 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-slate-100 text-slate-400"><FiCamera className="h-7 w-7" /></span>
          <p className="mt-4 text-lg font-black text-slate-800">{gone ? L.gone : L.notFound}</p>
          {gone && <p className="mt-1 text-sm text-slate-500">{L.goneNote}</p>}
        </div>
      </Screen>
    );
  }

  if (a?.expired) {
    return (
      <Screen>
        <div className="mt-24 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-slate-100 text-slate-400"><FiCamera className="h-7 w-7" /></span>
          <p className="mt-4 text-lg font-black text-slate-800">{L.gone}</p>
          <p className="mt-1 text-sm text-slate-500">{L.goneNote}</p>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <header className="pt-6 pb-4">
        {isGuide && (
          <button type="button" onClick={() => window.history.back()}
            className="mb-3 inline-flex h-10 items-center gap-1 rounded-xl bg-white px-3 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 cursor-pointer">
            <FiChevronLeft className="h-4 w-4" /> Volver
          </button>
        )}
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Nature Tours La Fortuna</p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">{L.title}</h1>
        {a ? (
          <p className="mt-0.5 text-sm font-semibold capitalize text-slate-500">{a.tourName} · {fmtDay(a.date)} · {fmtTime(a.time)}</p>
        ) : <div className="mt-1.5 h-4 w-56 animate-pulse rounded bg-slate-200" />}
        {a && (
          <div className="mt-4 flex items-center gap-3 rounded-3xl bg-gradient-to-br from-emerald-600 to-emerald-700 p-4 text-white shadow-lg shadow-emerald-700/20">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <FiLock className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-black leading-snug">{L.privTitle}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-emerald-50/90">
                {L.privDel} <span className="font-bold text-white">{new Date(a.expiresAt).toLocaleDateString(L.locale, { day: "numeric", month: "long" })}</span>.
              </p>
            </div>
          </div>
        )}
      </header>

      {/* Subiendo: se ve apenas se eligen las fotos. */}
      {up && (
        <div role="status" className="sticky top-[env(safe-area-inset-top)] z-20 -mx-4 mb-3 bg-slate-50/95 px-4 py-2">
          <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-emerald-200">
            <div className="flex items-center gap-2.5">
              <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600" />
              <p className="min-w-0 flex-1 text-sm font-black text-slate-800">{L.upTitle(up.total)}</p>
              <span className="shrink-0 text-sm font-bold tabular-nums text-emerald-700">{up.done}/{up.total}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-emerald-100">
              <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-300" style={{ width: `${Math.max(4, Math.round((up.done / up.total) * 100))}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{L.upNote}</p>
          </div>
        </div>
      )}

      {notice && <p role="alert" className="mb-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}

      {/* Galería */}
      {!data ? (
        <div className="grid grid-cols-3 gap-1.5">{Array.from({ length: 9 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-slate-200" />)}</div>
      ) : photos.length === 0 && !up ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <FiCamera className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 font-black text-slate-700">{L.empty}</p>
          <p className="mt-1 text-sm text-slate-400">{L.emptyNote}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {up?.items.map((it, i) => (
              <div key={`up-${i}`} className="relative aspect-square overflow-hidden rounded-xl bg-slate-200">
                <img src={it.src} alt="" className={`h-full w-full object-cover transition-opacity ${it.state === "up" ? "opacity-50" : ""}`} />
                <span className="absolute inset-0 grid place-items-center">
                  {it.state === "up" ? <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                    : it.state === "ok" ? <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-600 text-white"><FiCheck className="h-4 w-4" /></span>
                    : <span className="grid h-7 w-7 place-items-center rounded-full bg-red-600 text-white"><FiX className="h-4 w-4" /></span>}
                </span>
              </div>
            ))}
            {photos.map((p, i) => (
              <button key={p.id} type="button" onClick={() => setViewer(i)} aria-label={`Foto ${i + 1}`}
                className="relative aspect-square overflow-hidden rounded-xl bg-slate-200 cursor-pointer">
                <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
          {photos.length > 0 && <div className="mt-4">
            {ready?.saved ? (
              <button type="button" onClick={saveReady}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-50 font-black text-emerald-700 ring-1 ring-emerald-200 cursor-pointer">
                <FiCheck className="h-5 w-5" /> {L.savedAll(ready.files.length)}
              </button>
            ) : ready ? (
              <button type="button" onClick={saveReady}
                className="nt-pop flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-700 text-base font-black text-white shadow-lg shadow-emerald-600/30 ring-2 ring-emerald-300 active:scale-[0.98] cursor-pointer">
                <FiDownload className="h-5 w-5" /> {L.ready(ready.files.length)}
              </button>
            ) : (
              <button type="button" onClick={prepareAll} disabled={!!bulk && !bulk.files}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white font-bold text-slate-800 ring-1 ring-slate-200 disabled:opacity-70 cursor-pointer">
                {bulk && !bulk.files
                  ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600" />
                  : <FiDownload className="h-5 w-5" />}
                {bulk && !bulk.files ? L.preparing(bulk.done, bulk.total) : L.saveAll(photos.length)}
              </button>
            )}
            {bulk && !bulk.files && (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={bulk.total} aria-valuenow={bulk.done}>
                <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-300" style={{ width: `${Math.max(4, Math.round((bulk.done / Math.max(1, bulk.total)) * 100))}%` }} />
              </div>
            )}
          </div>}
        </>
      )}

      {/* Subir fotos (abajo, siempre a mano) */}
      {data && (
        <div className="sticky bottom-0 -mx-4 mt-6 bg-gradient-to-t from-slate-50 via-slate-50 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6">
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => { onFiles([...(e.target.files || [])]); e.target.value = ""; }} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={!!up}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-base font-black text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-80 cursor-pointer">
            {up ? (
              <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> {L.uploading(up.done, up.total)}</>
            ) : (
              <><FiCamera className="h-5 w-5" /> {L.add}</>
            )}
          </button>
        </div>
      )}

      {viewer != null && photos[viewer] && (
        <Viewer key={photos[viewer].id} photos={photos} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)}
          saved={savedIds.has(photos[viewer].id)} onSaved={(id) => markSaved([id])}
          onDelete={async (p) => {
            await deleteAlbumPhoto(token, p.id, by || null).catch((e) => setNotice(e.message));
            setViewer(null);
            load();
          }} />
      )}
    </Screen>
  );
}

function Screen({ children }) {
  return (
    <div className="min-h-dvh bg-slate-50 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto max-w-2xl px-4">{children}</div>
    </div>
  );
}

// Foto en grande: deslizar con flechas, guardar y borrar.
function Viewer({ photos, index, onIndex, onClose, onDelete, saved, onSaved }) {
  const p = photos[index];
  const [file, setFile] = useState(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  // Se descarga al abrir, así "Guardar" abre la hoja del sistema al instante.
  useEffect(() => {
    let alive = true;
    fetch(p.download, { cache: "no-store" }).then((r) => r.blob()).then((b) => {
      if (alive) setFile(new File([b], `nature-tours-${String(index + 1).padStart(3, "0")}.jpg`, { type: "image/jpeg" }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [p.download, index]);

  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && index < photos.length - 1) onIndex(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [index, photos.length, onIndex, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true">
      <div className="flex items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 text-white">
        <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10 cursor-pointer"><FiX className="h-6 w-6" /></button>
        <span className="text-sm font-semibold tabular-nums text-white/80">{index + 1} / {photos.length}</span>
        <span className="w-11" />
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <ZoomImage key={p.full} src={p.full} thumb={p.thumb} alt={`Foto ${index + 1}`}
          onPrev={index > 0 ? () => onIndex(index - 1) : undefined}
          onNext={index < photos.length - 1 ? () => onIndex(index + 1) : undefined} />
        {index > 0 && (
          <button type="button" onClick={() => onIndex(index - 1)} aria-label="Anterior"
            className="absolute left-2 hidden h-11 w-11 place-items-center rounded-full bg-black/40 text-white sm:grid cursor-pointer"><FiChevronLeft className="h-6 w-6" /></button>
        )}
        {index < photos.length - 1 && (
          <button type="button" onClick={() => onIndex(index + 1)} aria-label="Siguiente"
            className="absolute right-2 hidden h-11 w-11 place-items-center rounded-full bg-black/40 text-white sm:grid cursor-pointer"><FiChevronRight className="h-6 w-6" /></button>
        )}
      </div>
      <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {p.by && <p className="mb-2 text-center text-xs text-white/60">{L.by} {p.by}</p>}
        {ask ? (
          <div className="rounded-2xl bg-white/10 p-3 text-center">
            <p className="mb-3 text-sm font-semibold text-white">{L.delAsk}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setAsk(false)} className="h-12 flex-1 rounded-xl bg-white/15 font-bold text-white cursor-pointer">{L.no}</button>
              <button type="button" disabled={busy} onClick={async () => { setBusy(true); await onDelete(p); }}
                className="h-12 flex-1 rounded-xl bg-red-600 font-bold text-white disabled:opacity-60 cursor-pointer">{L.yes}</button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="button" onClick={async () => { if (file && (await saveFiles([file], [p]))) onSaved(p.id); }} disabled={!file}
              className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-xl font-bold disabled:opacity-60 cursor-pointer ${saved ? "bg-emerald-500 text-white" : "bg-white text-slate-900"}`}>
              {saved ? <FiCheck className="h-5 w-5" /> : !file ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" /> : <FiDownload className="h-5 w-5" />} {saved ? L.saved : !file ? L.loadingPhoto : L.save}
            </button>
            <button type="button" onClick={() => setAsk(true)} aria-label={L.del}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 font-bold text-white cursor-pointer">
              <FiTrash2 className="h-5 w-5" /> {L.del}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
