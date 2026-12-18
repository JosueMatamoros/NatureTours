// "No llegó": a propósito NO es de un toque. Sale un link discreto (solo cuando
// el tour ya empezó) y abre una hoja de confirmación con el nombre del cliente.
// Lo que nadie marca queda en verde solo después del tour.
import { useState } from "react";
import { FiUserX } from "react-icons/fi";

export function NoShowButton({ name, onConfirm, className = "" }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      setOpen(false);
    } catch (e) {
      setError(e?.message || "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  }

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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => !busy && setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="noshow-title"
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
              <FiUserX className="h-6 w-6" />
            </span>
            <h2 id="noshow-title" className="mt-3 text-center text-lg font-black text-slate-900">
              ¿{name || "Este cliente"} no llegó?
            </h2>
            <p className="mt-1 text-center text-sm text-slate-500">
              Marcalo solo si el grupo no se presentó al tour. Queda guardado quién lo marcó.
            </p>
            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-600">{error}</p>}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="rounded-xl border border-slate-200 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={confirm}
                className="rounded-xl bg-red-600 py-3 text-sm font-black text-white shadow-sm shadow-red-600/30 transition hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {busy ? "Guardando…" : "Sí, no llegó"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
