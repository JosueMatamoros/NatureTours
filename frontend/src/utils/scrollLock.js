/**
 * Keep the page behind a sheet/menu from moving while it's open.
 *
 * `overflow: hidden` on the body isn't enough on iPhone: Safari still lets you
 * drag the page, and it ends up scrolled when the sheet closes. Pinning the
 * body where it is and restoring the scroll on release does work. It counts
 * openings: with two sheets open, it releases when the last one closes.
 */
let open = 0;
let y = 0;

export function lockScroll() {
  if (open++ === 0) {
    y = window.scrollY;
    const b = document.body.style;
    b.position = "fixed";
    b.top = `-${y}px`;
    b.left = "0";
    b.right = "0";
    b.width = "100%";
    b.overflow = "hidden";
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--open > 0) return;
    const b = document.body.style;
    b.position = b.top = b.left = b.right = b.width = b.overflow = "";
    window.scrollTo(0, y);
  };
}

/** House motion: things grow in from ~94 % with a spring and leave faster. */
export const ENTER = { type: "spring", duration: 0.42, bounce: 0.16 };
export const EXIT = { duration: 0.16, ease: [0.4, 0, 1, 1] };
export const UNFOLD = { duration: 0.18, ease: [0.23, 1, 0.32, 1] };
