// Buscador del portal: botón de lupa (junto a las flechas de fecha) que abre una
// hoja arriba. Dueños: nombre o parte del código, todas las fechas, y al tocar
// un resultado van a ese día. Guías: solo código exacto, de hoy en adelante, y
// solo ven la info del resultado (el servidor aplica las mismas reglas).
import React, { useEffect, useRef, useState } from "react";
import { FiMessageSquare, FiSearch, FiX } from "react-icons/fi";
import SourceChip from "../SourceChip";
import { guideSearch } from "../../../services/guide.api";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
function whenLabel(ymd, hhmm) {
  const d = new Date(`${ymd}T00:00:00`);
  const [h, m] = hhmm.split(":").map(Number);
  const clock = `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year} · ${clock}`;
}

// Dueños: fila tocable (va al día). Guías: solo información.
function Row({ owner, onClick, children }) {
  const cls = "flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left";
  return owner ? (
    <button type="button" onClick={onClick} className={`${cls} transition hover:bg-slate-50 cursor-pointer`}>{children}</button>
  ) : (
    <div className={cls}>{children}</div>
  );
}

// onContact: las canceladas no salen en la lista del día, así que se contactan desde aquí
// (los datos del cliente siguen guardados).
export default function BookingSearchBar({ owner = false, onPick, onContact }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  // Resultados guardados con el texto que los pidió: si no coincide con lo
  // escrito, todavía está buscando.
  const [found, setFound] = useState({ term: "", results: [] });
  const seq = useRef(0);
  const term = q.trim();
  const minLen = owner ? 2 : 6; // los códigos (BR-…, GYG…) son largos
  const loading = term.length >= minLen && found.term !== term;
  const results = term.length >= minLen && found.term === term ? found.results : null;

  useEffect(() => {
    if (!open || term.length < minLen) return undefined;
    const my = ++seq.current;
    const t = setTimeout(() => {
      guideSearch(term)
        .then((r) => { if (my === seq.current) setFound({ term, results: r.results || [] }); })
        .catch(() => { if (my === seq.current) setFound({ term, results: [] }); });
    }, 250);
    return () => clearTimeout(t);
  }, [term, open, minLen]);

  function close() {
    setOpen(false);
    setQ("");
  }
  function pick(r) {
    close();
    onPick?.(r);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Buscar reserva" aria-label="Buscar reserva"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 cursor-pointer">
        <FiSearch className="h-4 w-4" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40" onClick={close}>
          <div className="mx-auto mt-[calc(env(safe-area-inset-top)+0.75rem)] w-[calc(100%-1.5rem)] max-w-lg rounded-2xl bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative">
              <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                type="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") close(); }}
                placeholder={owner ? "Nombre o código (BR-…, GYG…)" : "Código de reserva (BR-…, GYG…)"}
                aria-label="Buscar reserva por nombre o código"
                className="h-12 w-full rounded-xl bg-slate-50 pl-10 pr-11 text-base text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 [&::-webkit-search-cancel-button]:hidden"
              />
              <button type="button" onClick={close} aria-label="Cerrar búsqueda"
                className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-200 cursor-pointer">
                <FiX className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto">
              {term.length < minLen ? (
                <p className="px-3 py-4 text-center text-sm text-slate-400">
                  {owner ? "Busca en todas las fechas, pasadas y futuras." : "Escribe el código completo de la reserva."}
                </p>
              ) : loading ? (
                <p className="px-3 py-4 text-center text-sm text-slate-400">Buscando…</p>
              ) : results.length === 0 ? (
                <p className="px-3 py-4 text-center text-sm text-slate-400">{owner ? "Sin resultados" : "No hay ninguna reserva de hoy en adelante con ese código."}</p>
              ) : (
                <div className="pt-1.5">
                  {results.map((r) => (
                    <div key={r.id} className="flex items-center gap-1">
                    <Row owner={owner} onClick={() => pick(r)}>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`truncate font-bold ${r.cancelled ? "text-slate-400 line-through" : "text-slate-900"}`}>{r.name || "Sin nombre"}</span>
                          <SourceChip source={r.source} />
                          {r.cancelled && <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-600">Cancelada</span>}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {whenLabel(r.date, r.time)} · {r.pax} persona{r.pax === 1 ? "" : "s"}
                          {r.externalRef && <span className="ml-1.5 font-mono text-[11px] text-slate-400">{r.externalRef}</span>}
                        </p>
                      </div>
                    </Row>
                    {r.cancelled && onContact && (
                      <button type="button" onClick={() => { close(); onContact(r); }}
                        className="mr-1.5 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-violet-50 px-3 text-xs font-bold text-violet-700 ring-1 ring-violet-200 transition hover:bg-violet-100 cursor-pointer">
                        <FiMessageSquare className="h-3.5 w-3.5" /> Contactar
                      </button>
                    )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
