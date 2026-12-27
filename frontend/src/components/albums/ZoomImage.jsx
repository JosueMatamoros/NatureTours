// Foto en grande tipo galería del iPhone:
//  - pellizcar (2 dedos) o doble toque = zoom (hasta 4×); con zoom se arrastra
//    para mover la foto y NO se pasa a la siguiente.
//  - sin zoom, deslizar a los lados = anterior / siguiente.
import { useRef, useState } from "react";

const MAX = 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

// El padre le pone key={src}: al cambiar de foto se reinicia el zoom.
export default function ZoomImage({ src, thumb, alt = "", onPrev, onNext }) {
  const [z, setZ] = useState({ s: 1, x: 0, y: 0 });
  const [anim, setAnim] = useState(false);
  const g = useRef(null);       // gesto en curso
  const lastTap = useRef(0);
  const box = useRef(null);

  // Que el pan no saque la foto de la pantalla.
  const bound = (s, x, y) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return { s, x, y };
    const mx = (r.width * (s - 1)) / 2, my = (r.height * (s - 1)) / 2;
    return { s, x: clamp(x, -mx, mx), y: clamp(y, -my, my) };
  };

  function start(e) {
    setAnim(false);
    const t = e.touches;
    if (t.length === 2) {
      g.current = { kind: "pinch", d0: dist(t), s0: z.s, x0: z.x, y0: z.y };
    } else if (t.length === 1) {
      g.current = { kind: z.s > 1 ? "pan" : "swipe", sx: t[0].clientX, sy: t[0].clientY, x0: z.x, y0: z.y, moved: false };
    }
  }
  function move(e) {
    const c = g.current, t = e.touches;
    if (!c) return;
    if (c.kind === "pinch" && t.length === 2) {
      const s = clamp((c.s0 * dist(t)) / c.d0, 1, MAX);
      setZ(bound(s, c.x0, c.y0));
    } else if (c.kind === "pan" && t.length === 1) {
      c.moved = true;
      setZ((p) => bound(p.s, c.x0 + t[0].clientX - c.sx, c.y0 + t[0].clientY - c.sy));
    } else if (c.kind === "swipe" && t.length === 1) {
      if (Math.abs(t[0].clientX - c.sx) > 10) c.moved = true;
    }
  }
  function end(e) {
    const c = g.current;
    if (!c) return;
    if (c.kind === "pinch") {
      // Al soltar un dedo no se cuenta como deslizar; si quedó casi sin zoom, se suelta del todo.
      if (z.s < 1.05) { setAnim(true); setZ({ s: 1, x: 0, y: 0 }); }
      g.current = e.touches.length ? { kind: "hold" } : null;
      return;
    }
    if (c.kind === "swipe" && e.changedTouches.length) {
      const dx = e.changedTouches[0].clientX - c.sx;
      const dy = e.changedTouches[0].clientY - c.sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) onNext?.(); else onPrev?.(); }
      else if (!c.moved) {
        // Doble toque = zoom 2.5× donde se tocó / quitar zoom.
        const now = Date.now();
        if (now - lastTap.current < 300) {
          const r = box.current.getBoundingClientRect();
          const px = e.changedTouches[0].clientX - (r.left + r.width / 2);
          const py = e.changedTouches[0].clientY - (r.top + r.height / 2);
          setAnim(true); setZ(bound(2.5, -px * 1.5, -py * 1.5));
          lastTap.current = 0;
        } else lastTap.current = now;
      }
    } else if (c.kind === "pan" && !c.moved) {
      const now = Date.now();
      if (now - lastTap.current < 300) { setAnim(true); setZ({ s: 1, x: 0, y: 0 }); lastTap.current = 0; }
      else lastTap.current = now;
    }
    g.current = null;
  }

  return (
    <div ref={box} className="relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{ touchAction: "none" }}
      onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}
      onDoubleClick={() => { setAnim(true); setZ((p) => (p.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 })); }}>
      <div className="flex h-full w-full items-center justify-center will-change-transform"
        style={{ transform: `translate(${z.x}px, ${z.y}px) scale(${z.s})`, transition: anim ? "transform 220ms ease-out" : "none" }}>
        {thumb && <img src={thumb} alt="" draggable={false} className="absolute max-h-full max-w-full select-none object-contain" />}
        <img key={src} src={src} alt={alt} draggable={false} className="relative max-h-full max-w-full select-none object-contain" />
      </div>
    </div>
  );
}
