// Versión vieja de la app abierta tras subir una nueva: detectar y recargar.
const RELOAD_KEY = "nt_chunk_reload_at";

export function isStaleBuildError(err) {
  const msg = String(err?.message || err || "");
  return /dynamically imported module|Importing a module script failed|error loading dynamically|Loading chunk|ChunkLoadError|Unable to preload CSS/i.test(msg);
}

// Recarga una sola vez cada 30 s (si el problema sigue, se muestra la pantalla).
export function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 30000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* sin storage: recarga igual */ }
  window.location.reload();
  return true;
}

