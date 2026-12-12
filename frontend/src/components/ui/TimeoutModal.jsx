// src/components/ui/TimeoutModal.jsx
import { useLang } from "../../i18n/lang";

export default function TimeoutModal({ open, onClose, onHelp }) {
  const es = useLang() === "es";
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-gray-200">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 grid h-10 w-10 place-items-center rounded-xl bg-red-50 text-red-600 border border-red-100">
            {/* iconito simple */}
            <span className="text-xl">⏳</span>
          </div>

          <div className="flex-1">
            <h3 className="text-lg font-semibold text-gray-900">
              {es ? "Se acabó el tiempo" : "Time out"}
            </h3>
            <p className="mt-1 text-sm text-gray-600">
              {es ? (
                <>Tienes un máximo de <span className="font-semibold">20 minutos</span> para pagar tu reserva. Si no, el espacio se libera para otros clientes.</>
              ) : (
                <>You have a maximum of <span className="font-semibold">20 minutes</span> to pay for your reservation.
              Otherwise, it will be released for other customers.</>
              )}
            </p>

            <p className="mt-3 text-sm text-gray-600">
              {es
                ? "Si todavía quieres reservar, vuelve e inténtalo de nuevo. Si sigues teniendo problemas, escríbenos y te ayudamos."
                : "If you still want to reserve, please go back and try again. If you keep having trouble, contact us and we’ll help you."}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            onClick={onHelp}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            {es ? "Contactar soporte" : "Contact support"}
          </button>

          <button
            onClick={onClose}
            className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-black"
          >
            {es ? "Entendido" : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
