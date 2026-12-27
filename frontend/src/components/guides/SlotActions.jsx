// Fila de acciones al pie de cada horario del portal: Caballos · Reseña · Fotos.
// Cada quien ve solo las que le tocan (Marlon solo Caballos; guías Reseña y
// Fotos; Andy las tres) y se reparten el ancho por igual.
import React, { useState } from "react";
import { FiCamera, FiCheck, FiStar, FiX } from "react-icons/fi";
import { GiHorseHead } from "react-icons/gi";
import { slotProgress } from "../horses/horsesUtil";

function Tile({ onClick, icon, label, sub, tone, disabled = false, active = false, badge = 0, badgeTone = "amber" }) {
  const T = {
    horse: { ic: "bg-amber-500", soft: "text-amber-700" },
    horseDone: { ic: "bg-emerald-600", soft: "text-emerald-700" },
    review: { ic: active ? "bg-amber-400" : "bg-slate-200", soft: active ? "text-amber-700" : "text-slate-500" },
    photos: { ic: "bg-sky-500", soft: "text-sky-700" },
    photosOff: { ic: "bg-slate-200", soft: "text-slate-400" },
  }[tone];
  const inner = (
    <>
      <span className={`relative grid h-9 w-9 place-items-center rounded-2xl text-white shadow-sm ${T.ic}`}>
        {badge > 0 && <span className={`absolute -right-2 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full ${badgeTone === "green" ? "bg-emerald-500" : "bg-amber-500"} px-1 text-[10px] font-black text-white ring-2 ring-white`}>{badge}</span>}
        {React.createElement(icon, { className: `h-[18px] w-[18px] ${(tone === "review" && !active) || tone === "photosOff" ? "text-slate-400" : ""} ${tone === "review" && active ? "fill-white" : ""}` })}
      </span>
      <span className="mt-1.5 text-[13px] font-black leading-tight text-slate-800">{label}</span>
      <span className={`text-[11px] font-bold leading-tight ${T.soft}`}>{sub}</span>
    </>
  );
  const cls = "flex min-h-[84px] flex-1 flex-col items-center justify-center px-2 py-2.5 text-center transition";
  if (disabled) return <div className={cls}>{inner}</div>;
  return (
    <button type="button" onClick={onClick} className={`${cls} hover:bg-slate-50 active:scale-[0.97] active:bg-slate-100 cursor-pointer`}>
      {inner}
    </button>
  );
}

// Panel para escoger a quién pedirle reseña (todos o algunos).
function ReviewSheet({ rows, onReview, onClose }) {
  const [sel, setSel] = useState(() => new Set(rows.filter((r) => r.reviewWanted || r.reviewSent).map((r) => r.id)));
  const open = rows.filter((r) => !r.reviewSent);
  const allOn = open.every((r) => sel.has(r.id));
  const toggle = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  function save() {
    const on = open.filter((r) => sel.has(r.id) && !r.reviewWanted).map((r) => r.id);
    const off = open.filter((r) => !sel.has(r.id) && r.reviewWanted).map((r) => r.id);
    if (on.length) onReview(on, true);
    if (off.length) onReview(off, false);
    onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Pedir reseña</p>
            <h2 className="text-lg font-black text-slate-900">¿A quiénes?</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"><FiX className="h-5 w-5" /></button>
        </div>
        <p className="mb-3 text-sm text-slate-500">Se les manda el correo esa noche, después del tour.</p>
        {open.length > 1 && (
          <button type="button" onClick={() => setSel(allOn ? new Set(rows.filter((r) => r.reviewSent).map((r) => r.id)) : new Set(rows.map((r) => r.id)))}
            className="mb-2 text-sm font-bold text-emerald-700 cursor-pointer">{allOn ? "Quitar a todos" : "Escoger a todos"}</button>
        )}
        <div className="space-y-2">
          {rows.map((r) => {
            const on = sel.has(r.id);
            return (
              <button key={r.id} type="button" disabled={r.reviewSent} onClick={() => toggle(r.id)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ring-1 transition cursor-pointer disabled:cursor-default ${on ? "bg-amber-50 ring-amber-300" : "bg-white ring-slate-200 hover:bg-slate-50"}`}>
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${on ? "bg-amber-500 text-white" : "ring-2 ring-slate-300"}`}>{on && <FiCheck className="h-4 w-4" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-slate-800">{r.customer?.name || "Sin nombre"}</span>
                  <span className="block text-xs text-slate-500">{r.adults + (r.children || 0)} persona{r.adults + (r.children || 0) === 1 ? "" : "s"}{r.reviewSent ? " · ya se envió" : ""}</span>
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={save}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-black text-white hover:bg-emerald-700 cursor-pointer">
          <FiStar className="h-5 w-5" /> Listo
        </button>
      </div>
    </div>
  );
}

export function SlotActions({ horseSlot, onHorses, slot, onReview, readOnly, onPhotos, date, today }) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const tiles = [];
  if (horseSlot) {
    const { done, need } = slotProgress(horseSlot);
    tiles.push(<Tile key="h" onClick={onHorses} icon={GiHorseHead} label="Caballos" sub={`${done}/${need}`} tone={done >= need ? "horseDone" : "horse"} />);
  }
  // Reseña: igual que antes (se pide 24 h después; se puede cancelar mientras no salga).
  // Tours futuros: no sale. Hoy y ayer: se puede pedir. Más viejos: solo se ve el estado.
  const rows = slot.reservations.filter((r) => r.canReview && !r.noShow && r.isDay);
  const editable = rows.some((r) => r.reviewOpen);
  // Solo lectura (Mami): no ve lo de reseñas.
  if (rows.length && !readOnly) {
    const pending = rows.filter((r) => !r.reviewSent);
    const picked = rows.filter((r) => r.reviewWanted || r.reviewSent).length;
    const on = picked > 0;
    const sent = pending.length === 0;
    tiles.push(
      <Tile key="r" tone="review" active={on} icon={FiStar} label="Reseña"
        sub={sent ? "Enviada" : on ? (picked === rows.length ? "Pedida a todos" : `Pedida a ${picked}`) : editable ? "Pedir" : "No se pidió"}
        disabled={readOnly || sent || !editable}
        onClick={() => setReviewOpen(true)} />,
    );
  }
  if (onPhotos) {
    // Futuro: aún no se abre (evita equivocaciones). Viejo: el álbum dura hasta 3 días
    // después del tour; del 4.º día en adelante sale inactivo.
    const daysAgo = date && today ? Math.round((Date.parse(today) - Date.parse(date)) / 86400000) : 0;
    const future = daysAgo < 0;
    const gone = daysAgo > 3 || (daysAgo === 3 && `${today}T${new Date().toTimeString().slice(0, 5)}` >= `${today}T${String(slot.startTime).slice(0, 5)}`);
    tiles.push(
      <Tile key="f" onClick={onPhotos} icon={FiCamera} label="Fotos" tone={future || gone ? "photosOff" : "photos"}
        badge={future || gone ? 0 : slot.pendingPhotos || slot.photos || 0}
        badgeTone={slot.pendingPhotos ? "amber" : "green"}
        sub={future ? "El día del tour" : gone ? "Inactivo" : slot.pendingPhotos ? "Por revisar" : slot.photos ? `${slot.photos} foto${slot.photos === 1 ? "" : "s"}` : "QR"} disabled={future || gone} />,
    );
  }
  if (!tiles.length) return null;
  return (
    <>
      <div className="flex divide-x divide-slate-100 border-t border-slate-100 bg-white">
        {tiles}
      </div>
      {reviewOpen && (
        <ReviewSheet rows={slot.reservations.filter((r) => r.canReview && !r.noShow)} onReview={onReview} onClose={() => setReviewOpen(false)} />
      )}
    </>
  );
}
