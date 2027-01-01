// Página pública de fotos del tour (/fotos/:token). Sin sesión: entra quien
// tiene el link. Las fotos se achican en el navegador y se suben directo a R2.
const API_URL = import.meta.env.VITE_API_URL;

async function req(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) throw Object.assign(new Error(data?.message || "Error"), { status: res.status });
  return data;
}

export const getAlbum = (token) => req(`/api/albums/public/${token}`);
export const deleteAlbumPhoto = (token, id, by) =>
  req(`/api/albums/public/${token}/photos/${id}`, { method: "DELETE", body: JSON.stringify({ by }) });

// Achica una imagen a JPEG (lado mayor `max`).
function shrink(file, max, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve({ blob: b, w, h }) : reject(new Error("No se pudo leer la foto"))), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Formato no compatible")); };
    img.src = url;
  });
}

const put = (url, blob) => fetch(url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: blob })
  .then((r) => { if (!r.ok) throw new Error("Falló la subida"); });

// Sube fotos de 6 en 6. onProgress(hechas, total).
export async function uploadAlbumPhotos(token, files, by, onProgress) {
  const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));
  let done = 0;
  let failed = 0;
  onProgress?.(0, list.length);
  for (let i = 0; i < list.length; i += 6) {
    const chunk = list.slice(i, i + 6);
    const { items } = await req(`/api/albums/public/${token}/uploads`, { method: "POST", body: JSON.stringify({ count: chunk.length }) });
    const ok = [];
    await Promise.all(chunk.map(async (file, k) => {
      try {
        const full = await shrink(file, 3000, 0.86);
        const thumb = await shrink(file, 600, 0.75);
        await put(items[k].put, full.blob);
        await put(items[k].thumbPut, thumb.blob);
        ok.push({ key: items[k].key, thumbKey: items[k].thumbKey, width: full.w, height: full.h });
        onProgress?.(++done, list.length, i + k, true);
      } catch { failed++; onProgress?.(++done, list.length, i + k, false); }
    }));
    if (ok.length) await req(`/api/albums/public/${token}/photos`, { method: "POST", body: JSON.stringify({ photos: ok, by }) });
  }
  return { uploaded: list.length - failed, failed };
}
