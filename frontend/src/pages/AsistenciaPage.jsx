import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useDateParam } from "../hooks/useDateParam";
import {
  FiArrowLeft,
  FiCheck,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiCopy,
  FiUserCheck,
  FiUsers,
  FiX,
  FiAlertTriangle,
  FiCompass,
  FiCalendar,
} from "react-icons/fi";
import CalendarPicker from "../components/checkout/CalendarPicker";
import SourceChip from "../components/SourceChip";
import { AttendanceButton } from "../components/attendance/NoShowButton";
import { PAY_BAR, payState } from "../components/attendance/payState";
import {
  getAttendance,
  setArrived as apiSetArrived,
  setNoShow as apiSetNoShow,
  setCollected as apiSetCollected,
  setReviewSkip as apiSetReviewSkip,
} from "../../services/attendance.api";
import {
  getGuides,
  getGuideAssignments,
  assignGuide as apiAssignGuide,
  publishGuideOffer,
  cancelGuideOffer,
} from "../../services/guides.api";
import { GuideAssignSheet, GuideChip } from "../components/guides/GuideAssign";

const BUSINESS_TIME_ZONE = "America/Costa_Rica";
const TOUR_DURATION_MINUTES = 120;

// Tours reservables (para el alta manual). Si crece, traer del backend.
const TOURS = [
  { id: 2, name: "Horseback Riding", slots: ["08:00", "12:00", "15:00", "18:00"] },
  { id: 1, name: "Night Walk", slots: ["18:00", "20:00"] },
];

const MONTH_NAMES_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "set", "oct", "nov", "dic",
];
const MONTH_NAMES_FULL_ES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "setiembre", "octubre", "noviembre", "diciembre",
];
const WEEKDAY_NAMES_ES = [
  "Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado",
];
const WEEKDAY_SHORT_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// ─── Fechas ──────────────────────────────────────────────────────────────────
function getTodayYmdInTimeZone(timeZone = BUSINESS_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (t) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function shiftYmd(ymd, days) {
  if (!ymd || ymd.length < 10) return "";
  const base = new Date(`${ymd.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return "";
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function ymdParts(ymd) {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return { y, m, d };
}
function weekdayOf(ymd) {
  const { y, m, d } = ymdParts(ymd);
  return new Date(y, m - 1, d, 12, 0, 0).getDay();
}

function formatDayHeader(ymd, todayYmd, tomorrowYmd) {
  if (!ymd) return "";
  const { m, d, y } = ymdParts(ymd);
  const base = `${WEEKDAY_NAMES_ES[weekdayOf(ymd)]}, ${d} de ${MONTH_NAMES_FULL_ES[m - 1]} ${y}`;
  if (ymd === todayYmd) return `Hoy · ${base}`;
  if (ymd === tomorrowYmd) return `Mañana · ${base}`;
  return base;
}
function formatCompactDate(ymd) {
  if (!ymd) return "";
  const { m, d, y } = ymdParts(ymd);
  const month = MONTH_NAMES_ES[m - 1];
  return `${WEEKDAY_SHORT_ES[weekdayOf(ymd)]}, ${d} ${month.charAt(0).toUpperCase()}${month.slice(1)} ${y}`;
}

// ─── Horas ───────────────────────────────────────────────────────────────────
function formatClockTime(hhmm, { noon = "12 md" } = {}) {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr), m = Number(mStr);
  if (h === 12 && m === 0) return noon;
  const period = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${period}` : `${h12}:${String(m).padStart(2, "0")} ${period}`;
}
function addMinutesToHHMM(hhmm, minutes) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = h * 60 + m + minutes;
  const hh = Math.floor((total % (24 * 60)) / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
function formatSlotRange(startHHMM) {
  return `${formatClockTime(startHHMM)} – ${formatClockTime(addMinutesToHHMM(startHHMM, TOUR_DURATION_MINUTES))}`;
}

function paxLabel(r) {
  const parts = [`${r.adults} adulto${r.adults === 1 ? "" : "s"}`];
  if (r.children > 0) parts.push(`${r.children} niño${r.children === 1 ? "" : "s"}`);
  if (r.babies > 0) parts.push(`${r.babies} bebé${r.babies === 1 ? "" : "s"}`);
  return parts.join(" · ");
}

// ─── Copiar teléfono ─────────────────────────────────────────────────────────
function CopyPhone({ text }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy(e) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      if (navigator.vibrate) navigator.vibrate(30);
      setCopied(true);
      clearTimeout(handleCopy._t);
      handleCopy._t = setTimeout(() => setCopied(false), 1000);
    } catch {
      /* clipboard no disponible — ignorar */
    }
  }
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-700 hover:bg-gray-200"
      title="Copiar teléfono"
    >
      {text}
      {copied ? <FiCheck size={12} className="text-emerald-600" /> : <FiCopy size={12} className="text-gray-400" />}
    </button>
  );
}


// ─── Fila de una reserva ─────────────────────────────────────────────────────
// Reseña en Google (solo reservas web: son las que tienen correo). Toque = pedir / no pedir.
function ReviewToggle({ r, onReviewSkip }) {
  if (r.source !== "web") return null;
  if (r.reviewSentAt) {
    return <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">⭐ Reseña pedida</span>;
  }
  return (
    <button
      type="button"
      onClick={() => onReviewSkip([r.id], !r.reviewSkip)}
      title={r.reviewSkip ? "No se le va a pedir reseña. Toca para volver a pedirla." : "Se le pide reseña 24 h después del tour. Toca para NO pedirla."}
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 transition cursor-pointer ${
        r.reviewSkip ? "bg-gray-100 text-gray-500 ring-gray-200 line-through" : "bg-white text-amber-700 ring-amber-200 hover:bg-amber-50"
      }`}
    >
      {r.reviewSkip ? "⭐ Sin reseña" : "⭐ Pedir reseña"}
    </button>
  );
}

// Todo el tour: "No pedir reseñas" / reactivar (solo las web sin reseña enviada).
function SlotReviewToggle({ rows, onReviewSkip }) {
  const web = rows.filter((r) => r.source === "web" && !r.reviewSentAt);
  if (!web.length) return null;
  const allSkip = web.every((r) => r.reviewSkip);
  return (
    <button
      type="button"
      onClick={() => onReviewSkip(web.map((r) => r.id), !allSkip)}
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 transition cursor-pointer ${
        allSkip ? "bg-gray-100 text-gray-500 ring-gray-200" : "bg-white text-amber-700 ring-amber-200 hover:bg-amber-50"
      }`}
    >
      {allSkip ? "⭐ Sin reseñas en este tour · reactivar" : "⭐ No pedir reseñas a este tour"}
    </button>
  );
}

function ReservationRow({ r, onToggleArrived, onNoShow, onCollect, onUncollect, onReviewSkip, busy }) {
  const owes = r.owes;

  return (
    <div
      className={`relative flex flex-col gap-3 overflow-hidden rounded-2xl border-2 p-4 pl-5 transition sm:flex-row sm:items-center sm:justify-between ${
        r.noShow
          ? "border-red-200 bg-red-50/40"
          : owes
          ? "border-orange-300 bg-orange-50/40"
          : r.arrived
          ? "border-emerald-200 bg-emerald-50/60"
          : "border-gray-200 bg-white"
      }`}
    >
      {/* Estado de pago: verde pagada · naranja debe · gris la paga la OTA / no llegó */}
      <span aria-hidden className={`absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full ${PAY_BAR[payState(r)]}`} />
      {/* Info del cliente */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`font-bold ${r.noShow ? "text-red-500 line-through decoration-2" : r.arrived ? "text-emerald-800" : "text-gray-900"}`}>
            {r.customer?.name || <span className="text-gray-400">Sin nombre</span>}
          </p>
          <SourceChip source={r.source} />
          {r.tourLanguage === "es" && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700">Español</span>}
          {r.noShow && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-black text-red-700">
              No llegó{r.noShowBy ? ` · marcó ${r.noShowBy}` : ""}
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              r.paymentType === "full"
                ? "bg-emerald-100 text-emerald-700"
                : r.paymentType === "deposit"
                ? "bg-amber-100 text-amber-700"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {r.paymentType === "full" ? "Pago completo" : r.paymentType === "deposit" ? "Apartado 20%" : "Manual"}
          </span>
          {r.reseller && (
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
              {r.reseller.name}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-gray-500">{paxLabel(r)}</p>
        {r.guestNotes && <p className="mt-1 whitespace-pre-line rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800">📝 {r.guestNotes}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {r.customer?.phone ? (
            <CopyPhone text={r.customer.phone} />
          ) : (
            <span className="text-xs text-gray-400">Sin teléfono</span>
          )}
          <ReviewToggle r={r} onReviewSkip={onReviewSkip} />
        </div>
      </div>

      {/* Deuda: solo sale cuando debe */}
      {owes && (
        <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
          <div className="flex items-center gap-1.5 rounded-xl bg-orange-100 px-3 py-2 text-orange-800 ring-1 ring-orange-300">
            <FiAlertTriangle className="h-4 w-4" />
            <span className="text-sm font-black leading-none">Debe ${r.balanceDue.toFixed(2)}</span>
          </div>
          <span className="text-[11px] text-gray-400">Pagó ${r.paid.toFixed(2)}</span>
        </div>
      )}

      {/* Pasar lista: toque = llegó · mantener presionado / doble clic = cobrar o no llegó */}
      <div className="flex shrink-0 flex-col items-stretch sm:items-end">
        <AttendanceButton r={r} busy={busy} onToggle={onToggleArrived} onNoShow={onNoShow} onCollect={onCollect} onUncollect={onUncollect} variant="pill" />
      </div>
    </div>
  );
}

// ─── Página ──────────────────────────────────────────────────────────────────
export default function AsistenciaPage() {
  const navigate = useNavigate();

  const todayYmd = useMemo(() => getTodayYmdInTimeZone(), []);
  const tomorrowYmd = useMemo(() => shiftYmd(todayYmd, 1), [todayYmd]);

  const [date, setDate] = useDateParam(todayYmd);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  // Guías (lista) y asignaciones del día, keyed por `${tourId}|${startTime}`.
  const [guides, setGuides] = useState([]);
  const [assignments, setAssignmentsState] = useState({});
  const assignmentsRef = useRef({}); // siempre lo último (para clics seguidos)
  const setAssignments = useCallback((map) => {
    assignmentsRef.current = map;
    setAssignmentsState(map);
  }, []);
  // Guías que se están guardando: { "tourId|hora": [guideId, …] }
  const [pendingGuides, setPendingGuides] = useState({});
  const [guideError, setGuideError] = useState(null);
  // Estado de cada guía ("tourId|hora|guideId" → pending/confirmed) y publicaciones abiertas por horario.
  const [guideStatus, setGuideStatus] = useState({});
  const [offers, setOffers] = useState({});
  const [sheetKey, setSheetKey] = useState(null); // horario con la hoja de guías abierta

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getAttendance(date)
      .then((res) => setReservations(res.reservations || []))
      .catch(() => setError("Error al cargar la asistencia"))
      .finally(() => setLoading(false));
  }, [date]);

  useEffect(() => { load(); }, [load]);

  // Lista de guías activos (una vez).
  useEffect(() => {
    getGuides()
      .then((res) => setGuides((res.guides || []).filter((g) => g.active && g.isGuide !== false)))
      .catch(() => setGuides([]));
  }, []);

  // Asignaciones de guía por horario para la fecha activa. Cada horario puede
  // tener VARIOS guías → el valor es un array de guideIds. Se vuelven a pedir al
  // volver a la pestaña y cada 30 s, para ver lo que cambie otra persona.
  const assignSeq = useRef(0);
  const inFlight = useRef(0); // cambios de guía sin terminar
  const slotQueue = useRef({}); // cola por horario: los cambios van en orden

  const loadAssignments = useCallback(() => {
    const seq = ++assignSeq.current;
    return getGuideAssignments(date)
      .then((res) => {
        // Si mientras tanto se pidió otra vez o hay un cambio guardándose, esta respuesta ya es vieja.
        if (seq !== assignSeq.current || inFlight.current > 0) return;
        const map = {};
        const status = {};
        for (const a of res.assignments || []) {
          const key = `${a.tourId}|${a.startTime}`;
          (map[key] ||= []).push(a.guideId);
          status[`${key}|${a.guideId}`] = a.status || "confirmed";
        }
        const offerMap = {};
        for (const o of res.offers || []) offerMap[`${o.tourId}|${o.startTime}`] = o;
        setAssignments(map);
        setGuideStatus(status);
        setOffers(offerMap);
      })
      .catch(() => {});
  }, [date, setAssignments]);
  const loadAssignmentsRef = useRef(loadAssignments);
  loadAssignmentsRef.current = loadAssignments;

  useEffect(() => {
    setAssignments({});
    setPendingGuides({});
    loadAssignments();
  }, [loadAssignments, setAssignments]);

  useEffect(() => {
    const refresh = () => { if (!document.hidden) loadAssignments(); };
    const timer = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [loadAssignments]);

  useEffect(() => {
    if (!guideError) return;
    const t = setTimeout(() => setGuideError(null), 4000);
    return () => clearTimeout(t);
  }, [guideError]);

  function toggleSlotGuide(tourId, startTime, guideId) {
    const key = `${tourId}|${startTime}`;
    const current = assignmentsRef.current[key] || [];
    const assigned = !current.includes(guideId);
    // Optimista: se marca/desmarca al instante, sin esperar al servidor.
    setAssignments({
      ...assignmentsRef.current,
      [key]: assigned ? [...current, guideId] : current.filter((id) => id !== guideId),
    });
    // Asignado directo = gris hasta que el guía confirme.
    if (assigned) setGuideStatus((m) => ({ ...m, [`${key}|${guideId}`]: "pending" }));
    setPendingGuides((p) => ({ ...p, [key]: [...(p[key] || []), guideId] }));
    inFlight.current += 1;

    const run = () =>
      apiAssignGuide({ tourId, tourDate: date, startTime, guideId, assigned })
        .catch(() => setGuideError("No se pudo guardar el guía. Se recargó lo que hay guardado."))
        .finally(() => {
          inFlight.current -= 1;
          setPendingGuides((p) => {
            const list = [...(p[key] || [])];
            list.splice(list.indexOf(guideId), 1);
            return { ...p, [key]: list };
          });
          // Al terminar todos los cambios, se confirma contra el servidor.
          if (inFlight.current === 0) loadAssignmentsRef.current();
        });
    slotQueue.current[key] = (slotQueue.current[key] || Promise.resolve()).then(run);
  }

  async function publishSlot(tourId, startTime, guideIds) {
    await publishGuideOffer({ tourId, tourDate: date, startTime, guideIds });
    await loadAssignmentsRef.current();
  }

  async function cancelSlotOffer(offer) {
    await cancelGuideOffer(offer.id);
    await loadAssignmentsRef.current();
  }

  async function toggleArrived(r) {
    setBusyId(r.id);
    // Con "no llegó", el botón corrige a "sí llegó".
    const next = r.noShow ? true : !r.arrived;
    const patch = (p) => setReservations((list) => list.map((x) => (x.id === r.id ? { ...x, ...p } : x)));
    patch({ arrived: next, noShow: false, arrivedAuto: false, arrivedAt: next ? new Date().toISOString() : null }); // optimista
    try {
      await apiSetArrived(r.id, next);
    } catch {
      patch({ arrived: r.arrived, noShow: r.noShow, arrivedAuto: r.arrivedAuto, arrivedAt: r.arrivedAt }); // revertir
    } finally {
      setBusyId(null);
    }
  }

  // Saldo cobrado (ya confirmado en la hoja): queda pagada y como que llegó.
  async function markCollected(r) {
    setBusyId(r.id);
    try {
      const res = await apiSetCollected(r.id, true);
      setReservations((list) => list.map((x) => (x.id === r.id
        ? { ...x, arrived: true, noShow: false, owes: false, balanceDue: 0, paid: x.paid + x.balanceDue, collected: { ...res.collected, amount: Number(res.collected?.amount || 0) } }
        : x)));
    } catch (e) {
      console.error("cobrar:", e.message);
    } finally {
      setBusyId(null);
    }
  }
  // "No pedir reseña" (una reserva o todo el tour). Optimista; si falla, recarga.
  async function setReviewSkip(ids, skip) {
    setReservations((list) => list.map((x) => (ids.includes(x.id) ? { ...x, reviewSkip: skip } : x)));
    try {
      await apiSetReviewSkip(ids, skip);
    } catch (e) {
      console.error("reseña:", e.message);
      load();
    }
  }
  // Tocar la verde de un cobro: lo deshace (vuelve a deber).
  async function markUncollected(r) {
    setBusyId(r.id);
    try {
      await apiSetCollected(r.id, false);
      await load();
    } catch (e) {
      console.error("deshacer cobro:", e.message);
    } finally {
      setBusyId(null);
    }
  }

  // "No llegó" (ya confirmado en la hoja). Si falla, el error sale en la hoja.
  async function markNoShow(r) {
    await apiSetNoShow(r.id, true);
    setReservations((list) => list.map((x) => (x.id === r.id ? { ...x, arrived: false, noShow: true } : x)));
  }

  const stats = useMemo(() => {
    let groups = 0, pax = 0, arrived = 0, owedTotal = 0, owedCount = 0;
    for (const r of reservations) {
      groups += 1;
      pax += r.adults + r.children + r.babies;
      if (r.arrived) arrived += 1;
      if (r.owes) { owedTotal += r.balanceDue; owedCount += 1; }
    }
    return { groups, pax, arrived, owedTotal, owedCount };
  }, [reservations]);

  const bySlot = useMemo(() => {
    const map = new Map();
    for (const r of reservations) {
      const slot = String(r.startTime).slice(0, 5);
      if (!map.has(slot)) map.set(slot, []);
      map.get(slot).push(r);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([startTime, rows]) => ({
        startTime,
        tourId: rows[0]?.tourId ?? null,
        rows: rows.slice().sort((a, b) => (a.customer?.name || "").localeCompare(b.customer?.name || "")),
      }));
  }, [reservations]);

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
      {/* Encabezado */}
      <div className="mb-6 flex items-center gap-3">
        <button
          onClick={() => navigate("/matamoros")}
          className="grid h-10 w-10 place-items-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-100"
        >
          <FiArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-black text-gray-900">
            <FiUserCheck className="h-6 w-6 text-rose-600" />
            Control de Asistencia
          </h1>
          <p className="text-sm text-gray-500">Marcá quién va llegando. Los que deben dinero salen resaltados.</p>
        </div>
      </div>

      {/* Navegador de fecha */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCalendarOpen((o) => !o)}
            aria-label="Elegir fecha"
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl shadow-sm transition ${
              calendarOpen ? "bg-emerald-600 text-white" : "bg-white text-gray-500 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            <FiCalendar className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-0.5 rounded-xl bg-white p-1 shadow-sm ring-1 ring-gray-200">
            <button onClick={() => setDate((d) => shiftYmd(d, -1))} aria-label="Día anterior" className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100">
              <FiChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={() => setDate((d) => shiftYmd(d, 1))} aria-label="Día siguiente" className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100">
              <FiChevronRight className="h-4 w-4" />
            </button>
          </div>

          <span className="whitespace-nowrap text-base font-bold text-gray-800">{formatCompactDate(date)}</span>

          {calendarOpen && (
            <>
              <button
                type="button"
                aria-hidden
                tabIndex={-1}
                onClick={() => setCalendarOpen(false)}
                className="fixed inset-0 z-20 cursor-default"
              />
              <div className="absolute left-0 top-full z-30 mt-2 rounded-2xl border border-gray-200 bg-white p-2 shadow-xl">
                <CalendarPicker
                  selected={date}
                  bare
                  onSelect={(ymd) => {
                    if (ymd) {
                      setDate(ymd);
                      setCalendarOpen(false);
                    }
                  }}
                />
              </div>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setDate(todayYmd)}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              date === todayYmd ? "bg-emerald-600 text-white shadow-sm" : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            Hoy
          </button>
          <button
            onClick={() => setDate(tomorrowYmd)}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              date === tomorrowYmd ? "bg-orange-500 text-white shadow-sm" : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            Mañana
          </button>
        </div>
      </div>

      {/* Resumen */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-gray-400">Grupos</p>
          <p className="mt-1 text-2xl font-black text-gray-900">{stats.groups}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase text-gray-400">Personas</p>
          <p className="mt-1 text-2xl font-black text-gray-900">{stats.pax}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs font-semibold uppercase text-emerald-500">Llegaron</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{stats.arrived}<span className="text-base text-emerald-400">/{stats.groups}</span></p>
        </div>
        <div className={`rounded-2xl border p-4 ${stats.owedCount > 0 ? "border-red-300 bg-red-50" : "border-gray-200 bg-white"}`}>
          <p className={`text-xs font-semibold uppercase ${stats.owedCount > 0 ? "text-red-500" : "text-gray-400"}`}>Por cobrar</p>
          <p className={`mt-1 text-2xl font-black ${stats.owedCount > 0 ? "text-red-600" : "text-gray-900"}`}>${stats.owedTotal.toFixed(2)}</p>
        </div>
      </div>

      <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-emerald-700">
        {formatDayHeader(date, todayYmd, tomorrowYmd)}
      </h2>

      {loading && <p className="py-16 text-center text-sm text-gray-400">Cargando...</p>}
      {error && <p className="py-8 text-center font-semibold text-red-600">{error}</p>}
      {sheetKey && (() => {
        const [tourIdStr, startTime] = sheetKey.split("|");
        const tourId = Number(tourIdStr);
        const slot = bySlot.find((x) => x.startTime === startTime && x.tourId === tourId);
        const tourName = slot?.rows[0]?.tourName || slot?.rows[0]?.tour?.name || "";
        return (
          <GuideAssignSheet
            title={formatSlotRange(startTime)}
            subtitle={[tourName, date].filter(Boolean).join(" · ")}
            guides={guides}
            assigned={(assignments[sheetKey] || []).map((id) => ({ id, status: guideStatus[`${sheetKey}|${id}`] }))}
            offer={offers[sheetKey] || null}
            pending={pendingGuides[sheetKey] || []}
            onToggle={(guideId) => toggleSlotGuide(tourId, startTime, guideId)}
            onPublish={(ids) => publishSlot(tourId, startTime, ids)}
            onCancelOffer={() => cancelSlotOffer(offers[sheetKey])}
            onClose={() => setSheetKey(null)}
          />
        );
      })()}
      {guideError && (
        <div className="fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[90vw] rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-lg">
          {guideError}
        </div>
      )}

      {!loading && !error && bySlot.length === 0 && (
        <p className="py-16 text-center text-sm text-gray-400">No hay reservas para esta fecha.</p>
      )}

      {!loading && !error && (
        <div className="space-y-6">
          {bySlot.map((slot) => (
            <div key={slot.startTime}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600 text-white">
                  <FiClock className="h-4 w-4" />
                </span>
                <h3 className="text-lg font-black text-emerald-700">{formatSlotRange(slot.startTime)}</h3>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  {slot.rows.length} grupo{slot.rows.length === 1 ? "" : "s"}
                </span>
                <SlotReviewToggle rows={slot.rows} onReviewSkip={setReviewSkip} />
                {slot.tourId && (
                  <div className="ml-auto">
                    <GuideChip
                      guides={guides}
                      assigned={(assignments[`${slot.tourId}|${slot.startTime}`] || []).map((id) => ({ id, status: guideStatus[`${slot.tourId}|${slot.startTime}|${id}`] }))}
                      offer={offers[`${slot.tourId}|${slot.startTime}`]}
                      busy={(pendingGuides[`${slot.tourId}|${slot.startTime}`] || []).length > 0}
                      onClick={() => setSheetKey(`${slot.tourId}|${slot.startTime}`)}
                    />
                  </div>
                )}
              </div>
              <div className="space-y-2">
                {slot.rows.map((r) => (
                  <ReservationRow key={r.id} r={r} onToggleArrived={toggleArrived} onNoShow={markNoShow} onCollect={markCollected} onUncollect={markUncollected} onReviewSkip={setReviewSkip} busy={busyId === r.id} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
