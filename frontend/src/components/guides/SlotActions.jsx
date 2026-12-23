// Fila de acciones al pie de cada horario del portal: Caballos · Reseña · Fotos.
// Cada quien ve solo las que le tocan (Marlon solo Caballos; guías Reseña y
// Fotos; Andy las tres) y se reparten el ancho por igual.
import React from "react";
import { FiCamera, FiStar } from "react-icons/fi";
import { GiHorseHead } from "react-icons/gi";
import { slotProgress } from "../horses/horsesUtil";

function Tile({ onClick, icon, label, sub, tone, disabled = false, active = false }) {
  const T = {
    horse: { ic: "bg-amber-500", soft: "text-amber-700" },
    horseDone: { ic: "bg-emerald-600", soft: "text-emerald-700" },
    review: { ic: active ? "bg-amber-400" : "bg-slate-200", soft: active ? "text-amber-700" : "text-slate-500" },
    photos: { ic: "bg-sky-500", soft: "text-sky-700" },
  }[tone];
  const inner = (
    <>
      <span className={`grid h-9 w-9 place-items-center rounded-2xl text-white shadow-sm ${T.ic}`}>
        {React.createElement(icon, { className: `h-[18px] w-[18px] ${tone === "review" && !active ? "text-slate-500" : ""} ${tone === "review" && active ? "fill-white" : ""}` })}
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

export function SlotActions({ horseSlot, onHorses, slot, onReview, readOnly, onPhotos }) {
  const tiles = [];
  if (horseSlot) {
    const { done, need } = slotProgress(horseSlot);
    tiles.push(<Tile key="h" onClick={onHorses} icon={GiHorseHead} label="Caballos" sub={`${done}/${need}`} tone={done >= need ? "horseDone" : "horse"} />);
  }
  // Reseña: igual que antes (se pide 24 h después; se puede cancelar mientras no salga).
  const rows = slot.reservations.filter((r) => r.canReview && !r.noShow);
  if (rows.length) {
    const pending = rows.filter((r) => !r.reviewSent);
    const on = rows.some((r) => r.reviewWanted || r.reviewSent);
    const sent = pending.length === 0;
    tiles.push(
      <Tile key="r" tone="review" active={on} icon={FiStar} label="Reseña"
        sub={sent ? "Enviada" : on ? "Pedida" : "Pedir"}
        disabled={readOnly || sent}
        onClick={() => onReview(pending.map((r) => r.id), !on)} />,
    );
  }
  if (onPhotos) tiles.push(<Tile key="f" onClick={onPhotos} icon={FiCamera} label="Fotos" sub="QR" tone="photos" />);
  if (!tiles.length) return null;
  return (
    <div className="flex divide-x divide-slate-100 border-t border-slate-100 bg-white">
      {tiles}
    </div>
  );
}
