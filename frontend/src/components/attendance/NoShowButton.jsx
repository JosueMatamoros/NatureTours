// Pasar lista con UN botón (el ✓ de cada reserva):
//  - Reserva pagada: un toque = llegó (verde) / quitar llegó.
//  - Reserva que debe: 1er toque = llegó (botón $ con borde naranja); 2º toque =
//    ventana "¿Ya se le cobró?" → cobrado (✓ verde) o "no ha llegado" (error).
//    Tocar la verde de un cobro lo deshace (vuelve al $ naranja).
//  - Mantener presionado (o clic derecho en la compu): "No llegó".
// El color del botón dice el estado: gris sin marcar, naranja llegó y debe,
// verde listo, rojo no llegó.
// Nada se marca solo: llegó, no llegó y cobrado son siempre a mano.
import { useRef, useState } from "react";
import { FiCheck, FiDollarSign, FiLink, FiRotateCcw, FiUserX, FiX } from "react-icons/fi";
import { payState } from "./payState";

const LONG_MS = 450;
const fmt = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, "")}`;

function ActionSheet({ r, onClose, onNoShow, onArrived }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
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

// 2º toque en una que debe y ya llegó.
function CollectSheet({ r, onClose, onCollect, onUnarrive }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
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
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="collect-title" className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-orange-50 text-orange-500">
          <FiDollarSign className="h-6 w-6" />
        </span>
        <h2 id="collect-title" className="mt-3 text-center text-lg font-black text-slate-900">
          ¿Ya se le cobró {fmt(r.balanceDue)}?
        </h2>
        <p className="mt-1 text-center text-sm text-slate-500">{r.customer?.name || "Sin nombre"} · efectivo o SINPE</p>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-600">{error}</p>}
        <button
          type="button"
          disabled={!!busy}
          onClick={() => run("collect", () => onCollect(r))}
          className="mt-5 w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-sm shadow-emerald-600/30 transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          {busy === "collect" ? "Guardando…" : `Sí, ya cobré ${fmt(r.balanceDue)}`}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => run("unarrive", () => onUnarrive(r))}
          className="mt-2 w-full rounded-2xl border border-slate-200 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          {busy === "unarrive" ? "Guardando…" : (
            <>
              No ha llegado (fue un error)
              <span className="block text-xs font-semibold text-slate-400">Vuelve a gris, sin marcar</span>
            </>
          )}
        </button>
        <button type="button" disabled={!!busy} onClick={onClose} className="mt-1 w-full rounded-2xl py-3 text-sm font-bold text-slate-400 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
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
export function AttendanceButton({ r, busy, onToggle, onNoShow, onCollect, onUncollect, onArrived, variant = "round" }) {
  const [menu, setMenu] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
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
    if (st === "owes" && r.arrived && onCollect) return setCollectOpen(true); // 2º toque: ¿ya se cobró?
    if (r.collected && onUncollect) return onUncollect(r); // deshacer el cobro
    onToggle(r);
  };

  // Colores: gris sin marcar · $ naranja llegó y debe · verde listo · rojo no llegó.
  const owes = st === "owes";
  const tone = r.noShow
    ? "border-red-500 bg-red-500 text-white"
    : owes && r.arrived
    ? "border-orange-400 bg-orange-50 text-orange-500"
    : r.arrived
    ? "border-emerald-600 bg-emerald-600 text-white"
    : "border-slate-300 bg-white text-slate-300 hover:border-emerald-400 hover:text-emerald-500";

  const label = r.noShow
    ? "No llegó"
    : owes
    ? r.arrived ? `Llegó · cobrar ${fmt(r.balanceDue)}` : "Marcar"
    : r.collected ? `Pagó ${fmt(r.collected.amount)}` : r.arrived ? "Llegó" : "Marcar";

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onPointerDown={start}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => {
          e.preventDefault();
          cancel();
          setMenu(true);
        }}
        onClick={click}
        aria-label={`${label}. Mantén presionado para marcar que no llegó`}
        title={owes ? "1er toque: llegó · 2º toque: pagó · Mantener presionado: no llegó" : "Toque: llegó · Mantener presionado: no llegó"}
        style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none", touchAction: "manipulation" }}
        className={
          variant === "pill"
            ? `flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-bold transition disabled:opacity-50 cursor-pointer ${tone}`
            : `grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 transition disabled:opacity-50 cursor-pointer ${tone}`
        }
      >
        {r.noShow ? <FiX className="h-5 w-5" /> : owes && r.arrived ? <FiDollarSign className="h-5 w-5" /> : <FiCheck className="h-5 w-5" />}
        {variant === "pill" && <span>{label}</span>}
      </button>
      {collectOpen && (
        <CollectSheet r={r} onClose={() => setCollectOpen(false)} onCollect={onCollect} onUnarrive={onToggle} />
      )}
      {menu && (
        <ActionSheet r={r} onClose={() => setMenu(false)} onNoShow={onNoShow} onArrived={onArrived || onToggle} />
      )}
    </>
  );
}

// Etiqueta de pago: solo sale cuando la reserva debe.
// Con onClick: al tocarla se abre el panel para mandar el link del saldo.
export function PayChip({ r, onClick }) {
  if (payState(r) !== "owes") return null;
  const cls = "inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-orange-700 ring-1 ring-orange-200";
  if (!onClick) return <span className={cls}>Debe {fmt(r.balanceDue)}</span>;
  return (
    <button type="button" onClick={onClick} className={`${cls} hover:bg-orange-100 active:scale-95 cursor-pointer`}>
      Debe {fmt(r.balanceDue)} <FiLink className="h-3 w-3" />
    </button>
  );
}
