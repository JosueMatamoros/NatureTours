// Selector propio (en vez del <select> del sistema): opciones como botones
// grandes para tocar directo. options: [{ value, label, sub? }]
import { FiCheck } from "react-icons/fi";

export default function ChoiceChips({ value, onChange, options, cols = 4, tone = "emerald" }) {
  const on = {
    emerald: "bg-emerald-600 text-white ring-emerald-600 shadow-sm shadow-emerald-600/25",
    blue: "bg-blue-600 text-white ring-blue-600 shadow-sm shadow-blue-600/25",
    violet: "bg-violet-600 text-white ring-violet-600 shadow-sm shadow-violet-600/25",
  }[tone];
  const grid = { 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5" }[cols] || "grid-cols-4";
  return (
    <div role="radiogroup" className={`grid gap-2 ${grid}`}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={sel} onClick={() => onChange(o.value)}
            className={`relative flex min-h-12 flex-col items-center justify-center rounded-xl px-2 py-2 text-center text-sm font-bold ring-1 transition active:scale-95 cursor-pointer ${
              sel ? on : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
            }`}>
            {sel && <FiCheck className="absolute right-1.5 top-1.5 h-3 w-3 opacity-80" />}
            <span className="leading-tight">{o.label}</span>
            {o.sub && <span className={`text-[10px] font-semibold ${sel ? "text-white/80" : "text-slate-400"}`}>{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}
