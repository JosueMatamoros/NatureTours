// Pantalla de error de la app (en vez del "Unexpected Application Error!").
// Caso común: se subió una versión nueva y la app abierta pide un archivo que
// ya no existe → se recarga sola una vez para traer la versión nueva.
import { useEffect } from "react";
import { useNavigate, useRouteError } from "react-router-dom";
import { FiAlertTriangle, FiHome, FiRefreshCw } from "react-icons/fi";
import { isStaleBuildError, reloadForNewVersion } from "../../utils/staleBuild";


export default function RouteError() {
  const err = useRouteError();
  const navigate = useNavigate();
  const stale = isStaleBuildError(err);
  const notFound = err?.status === 404;

  useEffect(() => {
    if (stale) reloadForNewVersion();
    else console.error("[app] error de pantalla:", err);
  }, [stale, err]);

  const title = stale ? "Hay una versión nueva de la app" : notFound ? "No encontramos esta página" : "Algo salió mal en esta pantalla";
  const body = stale
    ? "Se actualizó mientras la tenías abierta. Toca «Recargar» para usar la versión nueva."
    : notFound
      ? "El link puede estar mal escrito o la página ya no existe."
      : "Recarga la página. Si vuelve a pasar, mándale una captura de esto a Josué.";
  const detail = !stale && !notFound ? String(err?.message || err?.statusText || err || "").slice(0, 300) : "";

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${stale ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}>
          {stale ? <FiRefreshCw className="h-7 w-7" /> : <FiAlertTriangle className="h-7 w-7" />}
        </span>
        <h1 className="mt-4 text-lg font-black text-slate-900">{title}</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{body}</p>
        {detail && <p className="mt-3 break-words rounded-xl bg-slate-50 px-3 py-2 text-left font-mono text-[11px] text-slate-500 ring-1 ring-slate-200">{detail}</p>}
        <div className="mt-5 grid gap-2">
          <button type="button" onClick={() => window.location.reload()}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-bold text-white hover:bg-emerald-700 cursor-pointer">
            <FiRefreshCw className="h-4 w-4" /> Recargar
          </button>
          <button type="button" onClick={() => navigate(-1)}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer">
            <FiHome className="h-4 w-4" /> Volver
          </button>
        </div>
      </div>
    </main>
  );
}
