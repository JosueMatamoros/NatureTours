// Canales de venta para filtrar reservas (colores = SourceChip).
export const CHANNELS = [
  { key: "all", label: "Todos", on: "bg-slate-800 text-white", off: "bg-white text-slate-600 ring-1 ring-slate-200", dot: null },
  { key: "direct", label: "Directo", on: "bg-emerald-600 text-white", off: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200", dot: "bg-emerald-500" },
  { key: "viator", label: "Viator", on: "bg-blue-600 text-white", off: "bg-blue-50 text-blue-700 ring-1 ring-blue-200", dot: "bg-blue-500" },
  { key: "gyg", label: "GetYourGuide", on: "bg-red-600 text-white", off: "bg-red-50 text-red-700 ring-1 ring-red-200", dot: "bg-red-500" },
];

export function channelOf(source) {
  if (source === "viator") return "viator";
  if (source === "gyg") return "gyg";
  if (source === "web" || source === "manual") return "direct";
  return "other";
}
