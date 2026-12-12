import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

function ScrollToTop() {
  const { pathname, state } = useLocation();
  const navigationType = useNavigationType();
  const prevPathname = useRef(pathname);

  useEffect(() => {
    // Solo hacer scroll al top si es una navegación PUSH (ir hacia adelante)
    // No hacer scroll si es POP (botón back/forward del browser)
    // Al cambiar de idioma (state.keepScroll) se queda donde estaba: la
    // página es la misma, solo cambia el texto.
    if (navigationType === "PUSH" && prevPathname.current !== pathname && !state?.keepScroll) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    prevPathname.current = pathname;
  }, [pathname, navigationType, state]);

  return null;
}

export default ScrollToTop;
