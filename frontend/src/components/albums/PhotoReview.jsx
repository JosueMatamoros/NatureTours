// Revisar las fotos que subió solo el iPhone del negocio antes de que el
// cliente las vea. Cuadrícula tipo galería del iPhone: vienen todas marcadas
// menos las movidas/parecidas; tocar marca o quita. «Publicar» es inmediato
// (las fotos ya están subidas): deja ver las marcadas y borra las demás.
import { useEffect, useMemo, useState } from "react";
import { FiCheck, FiChevronLeft } from "react-icons/fi";
import { albumPending, albumReview } from "../../../services/guide.api";

const FLAG = { movida: "Movida", parecida: "Parecida" };

export default function PhotoReview({ token, onDone, onClose }) {
  const [photos, setPhotos] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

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
          <p className="text-xs text-slate-500">Toca para quitar o marcar. El cliente solo ve las marcadas.</p>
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
            <div className="-mx-3 grid grid-cols-4 gap-0.5 sm:grid-cols-5">
              {photos.map((p) => {
                const on = sel.has(p.id);
                return (
                  <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={on} aria-label={on ? "Quitar foto" : "Marcar foto"}
                    className="relative aspect-square overflow-hidden bg-slate-100 cursor-pointer">
                    <img src={p.thumb} alt="" loading="lazy" className={`h-full w-full object-cover transition ${on ? "" : "opacity-40"}`} />
                    {p.flag && <span className="pointer-events-none absolute left-1 top-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-black text-white">{FLAG[p.flag] || p.flag}</span>}
                    <span className={`pointer-events-none absolute bottom-1 right-1 grid h-6 w-6 place-items-center rounded-full ring-2 ring-white shadow ${on ? "bg-sky-500 text-white" : "bg-black/20"}`}>
                      {on && <FiCheck className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                  </button>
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

    </div>
  );
}
