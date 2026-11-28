import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion as Motion, useReducedMotion } from "framer-motion";
import { FiX } from "react-icons/fi";
import { ENTER, EXIT, lockScroll } from "../../utils/scrollLock";

/** Phone: under 640 px. There panels are sheets that slide up from the bottom. */
function useIsMobile() {
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setMobile(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return mobile;
}

/**
 * A panel that opens from a field.
 *
 * - Desktop: hangs from the field and grows in from 94 % with the house spring.
 *   If it doesn't fit below, it opens upwards: never cut off.
 * - Phone: a sheet that slides up from the bottom, full width, with a title and
 *   a close button (thumb-friendly, never hidden by the keyboard).
 *
 * Escape, tapping outside or the backdrop close it; it leaves faster than it came.
 */
export default function Dropdown({ open, onClose, children, className = "", align = "left", label, title }) {
  const ref = useRef(null);
  const still = useReducedMotion();
  const mobile = useIsMobile();
  const [up, setUp] = useState(false);

  useLayoutEffect(() => {
    if (!open || mobile) return;
    const field = ref.current?.parentElement?.getBoundingClientRect();
    const height = ref.current?.offsetHeight ?? 360;
    // Measuring the layout before paint is what this effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (field) setUp(window.innerHeight - field.bottom < height + 16 && field.top > height + 16);
  }, [open, mobile]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    if (mobile) {
      const release = lockScroll();
      return () => { document.removeEventListener("keydown", onKey); release(); };
    }
    const outside = (e) => {
      const parent = ref.current?.parentElement;
      if (parent && !parent.contains(e.target)) onClose();
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, onClose, mobile]);

  if (mobile) {
    return createPortal(
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[80] flex flex-col justify-end">
            <Motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.2 } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              onClick={onClose}
              className="absolute inset-0 bg-emerald-950/55"
              aria-hidden
            />
            <Motion.div
              role="dialog"
              aria-modal="true"
              aria-label={label}
              initial={still ? { opacity: 0 } : { y: "100%" }}
              animate={{ y: 0, opacity: 1, transition: { type: "spring", duration: 0.45, bounce: 0.12 } }}
              exit={{ y: still ? 0 : "100%", opacity: still ? 0 : 1, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
              className="relative flex max-h-[88dvh] flex-col rounded-t-[1.75rem] bg-white text-gray-900 shadow-2xl"
            >
              <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-gray-200" aria-hidden />
              <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-3">
                <p className="text-xl font-bold text-emerald-900">{title ?? label}</p>
                <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
                  <FiX className="h-5 w-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {children}
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body,
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <Motion.div
          ref={ref}
          role="dialog"
          aria-label={label}
          initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: up ? 6 : -6 }}
          animate={{ opacity: 1, scale: 1, y: 0, transition: ENTER }}
          exit={{ opacity: 0, scale: still ? 1 : 0.97, transition: EXIT }}
          style={{ transformOrigin: `${up ? "bottom" : "top"} ${align}` }}
          className={`absolute z-30 rounded-2xl bg-white p-2 text-gray-900 shadow-[0_18px_50px_-12px_rgba(6,78,59,0.35)] ring-1 ring-black/5 ${
            up ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
          } ${align === "left" ? "left-0" : "right-0"} ${className}`}
        >
          {children}
        </Motion.div>
      )}
    </AnimatePresence>
  );
}
