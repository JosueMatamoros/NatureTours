// Pasar lista con UN botón (el ✓ de cada reserva):
//  - Un toque: llegó / quitar llegó.
//  - Mantener presionado (o doble clic en la compu): menú con "Cobré $X" (si
//    debe) y "No llegó". Así no se marca nada por error.
// El color del botón dice el estado: verde llegó, amarillo debe, rojo no llegó.
// Nada se marca solo: llegó, no llegó y cobrado son siempre a mano.
import { useRef, useState } from "react";
import { FiCheck, FiDollarSign, FiRotateCcw, FiUserX, FiX } from "react-icons/fi";
import { payState } from "./payState";

const LONG_MS = 450;
const fmt = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, "")}`;

function ActionSheet({ r, onClose, onNoShow, onCollect, onArrived }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const st = payState(r);

  async function run(key, fn) {
    setBusy(key);
    setError("");
    try {
      await fn();
      onClose();
    } catch (e) {
      setError(e?.message || "No se pudo guardar");
      setBusy(null);
    }
  }

  const opt = (key, Icon, label, sub, cls, fn) => (
    <button
      key={key}
      type="button"
      disabled={!!busy}
      onClick={() => run(key, fn)}
      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition disabled:opacity-50 cursor-pointer ${cls}`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/70">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-black">{busy === key ? "Guardando…" : label}</span>
        {sub && <span className="block text-xs opacity-75">{sub}</span>}
      </span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={r.customer?.name || "Reserva"}
        className="w-full max-w-sm rounded-3xl bg-white p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="px-1 text-center text-base font-black text-slate-900">{r.customer?.name || "Sin nombre"}</p>
        <p className="mb-3 px-1 text-center text-xs text-slate-500">¿Qué pasó con esta reserva?</p>
        {!r.isDay ? (
          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-center text-sm text-slate-500">Esto se marca el día del tour.</p>
        ) : (
          <div className="space-y-2">
            {st === "owes" && onCollect &&
              opt("collect", FiDollarSign, `Cobré ${fmt(r.balanceDue)}`, "Efectivo o SINPE · queda pagada y que llegó", "bg-amber-50 text-amber-900 hover:bg-amber-100", () => onCollect(r))}
            {r.noShow
              ? opt("undo", FiRotateCcw, "Sí llegó", "Quitar «no llegó»", "bg-emerald-50 text-emerald-900 hover:bg-emerald-100", () => onArrived(r))
              : onNoShow && opt("noshow", FiUserX, "No llegó", "El grupo no se presentó", "bg-red-50 text-red-800 hover:bg-red-100", () => onNoShow(r))}
          </div>
        )}
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-600">{error}</p>}
        <button
          type="button"
          disabled={!!busy}
          onClick={onClose}
          className="mt-3 w-full rounded-2xl py-3 text-sm font-bold text-slate-500 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

/**
 * Botón ✓ de pasar lista. variant "round" (portal de guías) o "pill" (panel).
 * onToggle(r) = un toque; onNoShow / onCollect / onArrived = desde el menú.
 */
export function AttendanceButton({ r, busy, onToggle, onNoShow, onCollect, onArrived, variant = "round" }) {
  const [menu, setMenu] = useState(false);
  const timer = useRef(null);
  const longPressed = useRef(false);
  const st = payState(r);

  const start = () => {
    longPressed.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      longPressed.current = true;
      if (navigator.vibrate) navigator.vibrate(15);
      setMenu(true);
    }, LONG_MS);
  };
  const cancel = () => clearTimeout(timer.current);
  const click = () => {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    if (r.noShow) {
      setMenu(true); // con "no llegó", se corrige desde el menú
      return;
    }
    onToggle(r);
  };

  // Colores: verde llegó · rojo no llegó · amarillo debe · gris sin marcar.
  const owes = st === "owes";
  const tone = r.noShow
    ? "border-red-500 bg-red-500 text-white"
    : owes
    ? r.arrived
      ? "border-amber-400 bg-amber-400 text-white"
      : "border-amber-400 bg-amber-50 text-amber-500"
    : r.arrived
    ? "border-emerald-600 bg-emerald-600 text-white"
    : "border-slate-300 bg-white text-slate-300 hover:border-emerald-400 hover:text-emerald-500";

  const label = r.noShow ? "No llegó" : owes ? `Debe ${fmt(r.balanceDue)}` : r.arrived ? "Llegó" : "Marcar";

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onPointerDown={start}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={click}
        onDoubleClick={() => {
          cancel();
          setMenu(true);
        }}
        aria-label={`${label}. Mantén presionado para cobrar o marcar que no llegó`}
        title="Toque: llegó · Mantener presionado o doble clic: cobrar / no llegó"
        style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none", touchAction: "manipulation" }}
        className={
          variant === "pill"
            ? `flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-bold transition disabled:opacity-50 cursor-pointer ${tone}`
            : `grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 transition disabled:opacity-50 cursor-pointer ${tone}`
        }
      >
        {r.noShow ? <FiX className="h-5 w-5" /> : owes && !r.arrived ? <FiDollarSign className="h-5 w-5" /> : <FiCheck className="h-5 w-5" />}
        {variant === "pill" && <span>{label}</span>}
      </button>
      {menu && (
        <ActionSheet r={r} onClose={() => setMenu(false)} onNoShow={onNoShow} onCollect={onCollect} onArrived={onArrived || onToggle} />
      )}
    </>
  );
}

// Etiqueta de pago: solo sale cuando la reserva debe.
export function PayChip({ r }) {
  if (payState(r) !== "owes") return null;
  return (
    <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-amber-700 ring-1 ring-amber-200">
      Debe {fmt(r.balanceDue)}
    </span>
  );
}
