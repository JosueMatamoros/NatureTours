// Revisar las fotos que subió solo el iPhone del negocio antes de que el
// cliente las vea. Vienen todas marcadas menos las movidas/parecidas; se toca
// para quitar o poner, y «Publicar» deja ver las marcadas y borra las demás.
import { useEffect, useMemo, useRef, useState } from "react";
import { FiCheck, FiChevronLeft, FiChevronRight, FiX } from "react-icons/fi";
import { albumPending, albumReview } from "../../../services/guide.api";

const FLAG = { movida: "Movida", parecida: "Parecida" };

export default function PhotoReview({ token, onDone, onClose }) {
  const [photos, setPhotos] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [zoom, setZoom] = useState(null); // índice de la foto en grande
  const touchX = useRef(null);

  useEffect(() => {
    albumPending(token)
      .then((d) => { setPhotos(d.photos); setSel(new Set(d.photos.filter((p) => !p.flag).map((p) => p.id))); })
      .catch((e) => setError(e.message));
  }, [token]);

  const toggle = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const flagged = useMemo(() => (photos || []).filter((p) => p.flag).length, [photos]);
  const allOn = photos && sel.size === photos.length;

  async function publish() {
    setSaving(true); setError("");
    try {
      const publishIds = photos.filter((p) => sel.has(p.id)).map((p) => p.id);
      const discard = photos.filter((p) => !sel.has(p.id)).map((p) => p.id);
      const r = await albumReview(token, publishIds, discard);
      onDone?.(r);
    } catch (e) { setError(e.message); setSaving(false); }
  }

  return (
    // stopPropagation: vive dentro de la hoja de Fotos, cuyo fondo se cierra al tocarlo.
    <div className="fixed inset-0 z-[60] flex flex-col bg-white" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2 border-b border-slate-100 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} aria-label="Volver" className="grid h-11 w-11 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"><FiChevronLeft className="h-6 w-6" /></button>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-black text-slate-900">Revisar fotos del iPhone</h2>
          <p className="text-xs text-slate-500">Toca una foto para verla en grande; el círculo la marca o la quita.</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3">
        {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {!photos && !error && <div className="grid grid-cols-3 gap-1.5">{Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-slate-100" />)}</div>}
        {photos && photos.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No hay fotos por revisar.</p>}
        {photos && photos.length > 0 && (
          <>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-700">
                {sel.size} de {photos.length} marcadas
                {flagged > 0 && <span className="text-amber-700"> · {flagged} movida{flagged === 1 ? "" : "s"} o repetida{flagged === 1 ? "" : "s"} sin marcar</span>}
              </p>
              <button type="button" onClick={() => setSel(allOn ? new Set() : new Set(photos.map((p) => p.id)))}
                className="shrink-0 rounded-full px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 cursor-pointer">
                {allOn ? "Quitar todas" : "Marcar todas"}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {photos.map((p, i) => {
                const on = sel.has(p.id);
                return (
                  <div key={p.id} className="relative aspect-square">
                    {/* Tocar la foto = verla en grande; el círculo = marcar/quitar */}
                    <button type="button" onClick={() => setZoom(i)} aria-label="Ver en grande"
                      className={`h-full w-full overflow-hidden rounded-xl transition cursor-pointer ${on ? "ring-[3px] ring-emerald-500" : "opacity-45 grayscale"}`}>
                      <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                    <button type="button" onClick={() => toggle(p.id)} aria-pressed={on} aria-label={on ? "Quitar foto" : "Marcar foto"}
                      className="absolute left-0 top-0 grid h-11 w-11 place-items-center cursor-pointer">
                      <span className={`grid h-7 w-7 place-items-center rounded-full shadow ${on ? "bg-emerald-500 text-white" : "bg-white/95 text-slate-400 ring-1 ring-slate-300"}`}>
                        {on ? <FiCheck className="h-4 w-4" /> : <FiX className="h-4 w-4" />}
                      </span>
                    </button>
                    {p.flag && <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black text-white">{FLAG[p.flag] || p.flag}</span>}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {photos && photos.length > 0 && (
        <div className="border-t border-slate-100 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={publish} disabled={saving}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-black text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer">
            <FiCheck className="h-5 w-5" />
            {saving ? "Guardando…" : sel.size ? `Publicar ${sel.size} foto${sel.size === 1 ? "" : "s"}` : "Descartar todas"}
          </button>
          {photos.length - sel.size > 0 && sel.size > 0 && (
            <p className="mt-1.5 text-center text-xs text-slate-500">Las {photos.length - sel.size} sin marcar se borran.</p>
          )}
        </div>
      )}

      {zoom != null && photos?.[zoom] && (() => {
        const p = photos[zoom];
        const on = sel.has(p.id);
        const go = (d) => setZoom((zoom + d + photos.length) % photos.length);
        return (
          <div className="fixed inset-0 z-[70] flex flex-col bg-black" role="dialog" aria-modal="true"
            onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (touchX.current ?? 0); if (dx < -50) go(1); if (dx > 50) go(-1); }}>
            <div className="flex items-center justify-between px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
              <span className="text-sm font-bold">{zoom + 1} / {photos.length}{p.flag ? ` · ${FLAG[p.flag] || p.flag}` : ""}</span>
              <button type="button" onClick={() => setZoom(null)} aria-label="Cerrar" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10 cursor-pointer"><FiX className="h-6 w-6" /></button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
              {/* La miniatura sale de una vez; la grande la reemplaza al cargar */}
              <img key={p.id + "t"} src={p.thumb} alt="" className="absolute max-h-full max-w-full object-contain blur-[1px]" />
              <img key={p.id} src={p.full} alt="" className="relative max-h-full max-w-full object-contain" />
            </div>
            <div className="flex items-center gap-3 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              <button type="button" onClick={() => go(-1)} aria-label="Anterior" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-white cursor-pointer"><FiChevronLeft className="h-6 w-6" /></button>
              <button type="button" onClick={() => toggle(p.id)}
                className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-black cursor-pointer ${on ? "bg-emerald-500 text-white" : "bg-white text-slate-800"}`}>
                {on ? <><FiCheck className="h-5 w-5" /> Marcada (tocar para quitar)</> : "Marcar esta"}
              </button>
              <button type="button" onClick={() => go(1)} aria-label="Siguiente" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-white cursor-pointer"><FiChevronRight className="h-6 w-6" /></button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
