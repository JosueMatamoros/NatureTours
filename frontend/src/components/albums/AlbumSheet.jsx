// Fotos del tour en el portal: botón por horario + hoja con el QR para que los
// clientes escaneen al empezar, el link y "abrir álbum" para subir las fotos.
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import { FiCamera, FiChevronRight, FiCopy, FiRotateCcw, FiShare2, FiX } from "react-icons/fi";
import { albumForSlot, albumRestore } from "../../../services/guide.api";

export function PhotosBar({ onOpen }) {
  return (
    <button type="button" onClick={onOpen}
      className="flex w-full items-center gap-3 border-t border-sky-100 bg-sky-50 px-4 py-3 text-left transition hover:bg-sky-100 cursor-pointer">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-600 text-white"><FiCamera className="h-5 w-5" /></span>
      <span className="flex-1 text-sm font-black text-slate-800">Fotos del tour</span>
      <span className="text-xs font-semibold text-sky-700">QR</span>
      <FiChevronRight className="h-5 w-5 text-slate-400" />
    </button>
  );
}

export default function AlbumSheet({ tourId, date, time, label, onClose }) {
  const navigate = useNavigate();
  const [a, setA] = useState(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let alive = true;
    albumForSlot(tourId, date, time)
      .then(async (r) => {
        if (!alive) return;
        setA(r);
        setQr(await QRCode.toDataURL(r.url, { errorCorrectionLevel: "M", margin: 1, width: 560, color: { dark: "#064e3b", light: "#ffffff" } }));
      })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [tourId, date, time]);

  async function copy() {
    try { await navigator.clipboard.writeText(a.url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* sin portapapeles */ }
  }
  async function share() {
    try { await navigator.share({ title: "Fotos del tour", url: a.url }); } catch { /* cancelado */ }
  }
  async function restore() {
    setRestoring(true);
    try { await albumRestore(a.token); setA((x) => ({ ...x, photos: x.photos + x.deleted, deleted: 0 })); }
    catch (e) { setError(e.message); }
    setRestoring(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Fotos del tour</p>
            <h2 className="truncate text-lg font-black text-slate-900">{label}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"><FiX className="h-5 w-5" /></button>
        </div>

        {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {!a && !error && <div className="mx-auto aspect-square w-full max-w-[280px] animate-pulse rounded-3xl bg-slate-100" />}

        {a && (
          <>
            <p className="mb-3 text-center text-sm text-slate-600">Al empezar, que los clientes escaneen este código para ver y subir fotos.</p>
            <div className="mx-auto w-full max-w-[280px] rounded-3xl bg-white p-3 ring-1 ring-slate-200">
              {qr ? <img src={qr} alt="Código QR del álbum" className="h-auto w-full" /> : <div className="aspect-square animate-pulse rounded-2xl bg-slate-100" />}
            </div>
            <p className="mt-3 text-center text-sm font-semibold text-slate-700">
              {a.photos} foto{a.photos === 1 ? "" : "s"} · se borra el {new Date(a.expiresAt).toLocaleDateString("es-CR", { day: "numeric", month: "short" })}
            </p>

            <button type="button" onClick={() => navigate(`/fotos/${a.token}`)}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-black text-white hover:bg-emerald-700 cursor-pointer">
              <FiCamera className="h-5 w-5" /> Abrir álbum y subir fotos
            </button>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={copy}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer">
                <FiCopy className="h-4 w-4" /> {copied ? "¡Copiado!" : "Copiar link"}
              </button>
              {typeof navigator !== "undefined" && navigator.share && (
                <button type="button" onClick={share}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer">
                  <FiShare2 className="h-4 w-4" /> Compartir
                </button>
              )}
            </div>
            {a.deleted > 0 && (
              <button type="button" onClick={restore} disabled={restoring}
                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-50 text-sm font-bold text-amber-800 ring-1 ring-amber-200 disabled:opacity-60 cursor-pointer">
                <FiRotateCcw className="h-4 w-4" /> Recuperar {a.deleted} foto{a.deleted === 1 ? "" : "s"} borrada{a.deleted === 1 ? "" : "s"}
              </button>
            )}
            <p className="mt-3 text-center text-xs text-slate-400">El link también les llega en el correo de la noche.</p>
          </>
        )}
      </div>
    </div>
  );
}
