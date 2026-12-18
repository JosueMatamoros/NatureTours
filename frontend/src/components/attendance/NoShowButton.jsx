// Acciones de pasar lista que NO son de un toque: abren una hoja de
// confirmación con el nombre del cliente.
//  - "No llegó": link discreto, solo cuando el tour ya empezó.
//  - "Cobrar $X": cuando la reserva debe saldo (efectivo / SINPE), desde el día del tour.
// Lo que nadie marca queda en verde solo después del tour, salvo las que deben.
import { useState } from "react";
import { FiDollarSign, FiUserX } from "react-icons/fi";

function ConfirmSheet({ icon, tone, title, text, confirmLabel, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const red = tone === "red";

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError(e?.message || "No se pudo guardar");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="att-confirm-title"
        className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <span className={`mx-auto grid h-12 w-12 place-items-center rounded-full ${red ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"}`}>
          {icon}
        </span>
        <h2 id="att-confirm-title" className="mt-3 text-center text-lg font-black text-slate-900">{title}</h2>
        <p className="mt-1 text-center text-sm text-slate-500">{text}</p>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-600">{error}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={confirm}
            className={`rounded-xl py-3 text-sm font-black text-white shadow-sm transition disabled:opacity-50 cursor-pointer ${
              red ? "bg-red-600 shadow-red-600/30 hover:bg-red-700" : "bg-emerald-600 shadow-emerald-600/30 hover:bg-emerald-700"
            }`}
          >
            {busy ? "Guardando…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function NoShowButton({ name, onConfirm, className = "" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-400 underline-offset-2 transition hover:text-red-600 hover:underline cursor-pointer ${className}`}
      >
        <FiUserX className="h-3.5 w-3.5" /> No llegó
      </button>
      {open && (
        <ConfirmSheet
          icon={<FiUserX className="h-6 w-6" />}
          tone="red"
          title={`¿${name || "Este cliente"} no llegó?`}
          text="Marcalo solo si el grupo no se presentó al tour. Queda guardado quién lo marcó."
          confirmLabel="Sí, no llegó"
          onConfirm={onConfirm}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function CollectButton({ name, amount, onConfirm, className = "" }) {
  const [open, setOpen] = useState(false);
  const money = `$${Number(amount).toFixed(2).replace(/\.00$/, "")}`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-9 items-center gap-1 rounded-lg border-2 border-amber-400 bg-amber-50 px-2.5 text-xs font-black text-amber-800 transition hover:bg-amber-100 cursor-pointer ${className}`}
      >
        <FiDollarSign className="h-3.5 w-3.5" /> Cobrar {money}
      </button>
      {open && (
        <ConfirmSheet
          icon={<FiDollarSign className="h-6 w-6" />}
          tone="green"
          title={`¿Cobraste ${money} a ${name || "este cliente"}?`}
          text="En efectivo o SINPE. La reserva queda pagada y como que llegó. Queda guardado quién lo cobró."
          confirmLabel={`Sí, cobré ${money}`}
          onConfirm={onConfirm}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
