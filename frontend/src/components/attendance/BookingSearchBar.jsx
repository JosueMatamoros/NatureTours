// Buscador del portal: filtro por canal (Directo / Viator / GetYourGuide, con
// sus colores) para el día que se está viendo, y búsqueda por nombre o código
// de reserva en todas las fechas (solo quien ve todos los tours).
import React, { useEffect, useRef, useState } from "react";
import { FiSearch, FiX } from "react-icons/fi";
import SourceChip from "../SourceChip";
import { guideSearch } from "../../../services/guide.api";
import { CHANNELS } from "./channels";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
function whenLabel(ymd, hhmm) {
  const d = new Date(`${ymd}T00:00:00`);
  const [h, m] = hhmm.split(":").map(Number);
  const clock = `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year} · ${clock}`;
}

export default function BookingSearchBar({ channel, onChannel, counts = {}, canSearch, onPick }) {
  const [q, setQ] = useState("");
  // Resultados guardados con el texto que los pidió: si no coincide con lo
  // escrito, todavía está buscando.
  const [found, setFound] = useState({ term: "", results: [] });
  const [open, setOpen] = useState(false);
  const seq = useRef(0);
  const term = q.trim();
  const loading = term.length >= 2 && found.term !== term;
  const results = term.length >= 2 && found.term === term ? found.results : null;

  useEffect(() => {
    if (!canSearch || term.length < 2) return undefined;
    const my = ++seq.current;
    const t = setTimeout(() => {
      guideSearch(term)
        .then((r) => { if (my === seq.current) setFound({ term, results: r.results || [] }); })
        .catch(() => { if (my === seq.current) setFound({ term, results: [] }); });
    }, 250);
    return () => clearTimeout(t);
  }, [term, canSearch]);

  function pick(r) {
    setOpen(false);
    setQ("");
    onPick?.(r);
  }

  return (
    <div className="mb-4 space-y-2.5">
      {canSearch && (
        <div className="relative">
          <FiSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); e.currentTarget.blur(); } }}
            placeholder="Buscar nombre o código (BR-…, GYG…)"
            aria-label="Buscar reserva por nombre o código"
            className="h-11 w-full rounded-xl border-0 bg-white pl-10 pr-10 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Borrar búsqueda"
              className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
              <FiX className="h-4 w-4" />
            </button>
          )}

          {open && q.trim().length >= 2 && (
            <>
              <button type="button" aria-hidden tabIndex={-1} onClick={() => setOpen(false)} className="fixed inset-0 z-20 cursor-default" />
              <div className="absolute inset-x-0 top-full z-30 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                {loading && results == null ? (
                  <p className="px-3 py-4 text-center text-sm text-slate-400">Buscando…</p>
                ) : results && results.length === 0 ? (
                  <p className="px-3 py-4 text-center text-sm text-slate-400">Sin resultados</p>
                ) : (
                  (results || []).map((r) => (
                    <button key={r.id} type="button" onClick={() => pick(r)}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-50 cursor-pointer">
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
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="group" aria-label="Filtrar por canal">
        {CHANNELS.map((c) => {
          const active = channel === c.key;
          const n = counts[c.key];
          return (
            <button key={c.key} type="button" onClick={() => onChannel(c.key)} aria-pressed={active}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition cursor-pointer ${active ? `${c.on} shadow-sm` : c.off}`}>
              {c.dot && <span className={`h-2 w-2 rounded-full ${active ? "bg-white/90" : c.dot}`} />}
              {c.label}
              {n != null && <span className={`tabular-nums ${active ? "opacity-80" : "opacity-60"}`}>{n}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
