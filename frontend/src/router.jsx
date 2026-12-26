import { lazy, Suspense, useEffect } from "react";
import RouteError from "./components/ui/RouteError";
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  ScrollRestoration,
} from "react-router-dom";
import ScrollToTop from "./ScrollToTop";
import AdminGuard from "./router/AdminGuard";
import { useAppShell } from "./hooks/useAppShell";
import { PATHS, PATHS_ES, FLOW_ROUTES } from "./seo/seoData";

import Home from "./pages/HomePage";
import NotFound from "./pages/NotFound";

const Checkout = lazy(() => import("./pages/Checkout"));
const Success = lazy(() => import("./pages/Success"));
const SelecTour = lazy(() => import("./pages/SelecTourPage"));
const PaymentPage = lazy(() => import("./pages/PaymentPage"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const ToursPage = lazy(() => import("./pages/ToursPage"));
const NightWalkPage = lazy(() => import("./pages/NightWalkPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const ReservacionesPage = lazy(() => import("./pages/ReservacionesPage"));
const AsistenciaPage = lazy(() => import("./pages/AsistenciaPage"));
const GuiasPage = lazy(() => import("./pages/GuiasPage"));
const SlotsPage = lazy(() => import("./pages/SlotsPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const GuiaPortalPage = lazy(() => import("./pages/GuiaPortalPage"));
const ResellerPage = lazy(() => import("./pages/ResellerPage"));
const ResellersAdminPage = lazy(() => import("./pages/ResellersAdminPage"));
const SpecialLinkPage = lazy(() => import("./pages/SpecialLinkPage"));
const CustomPaymentPage = lazy(() => import("./pages/CustomPaymentPage"));
const SpecialLinksAdminPage = lazy(() => import("./pages/SpecialLinksAdminPage"));
const FinanzasPage = lazy(() => import("./pages/FinanzasPage"));
const CaballosPage = lazy(() => import("./pages/CaballosPage"));
const MensajesPage = lazy(() => import("./pages/MensajesPage"));
const FotosPage = lazy(() => import("./pages/FotosPage"));

function PageLoader() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
    </div>
  );
}

function LazyPage({ children }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

function RootLayout() {
  // Manifest + meta de iOS en /asistencia y /matamoros (instalable como app).
  useAppShell();

  // Quita el velo de arranque (spa-boot) que index.html activa en rutas no
  // prerenderizadas; a partir de aquí ya se ve la ruta correcta, no el home.
  useEffect(() => {
    document.documentElement.classList.remove("spa-boot");
  }, []);

  return (
    <>
      <ScrollRestoration getKey={(location) => location.pathname} />
      <ScrollToTop />
      <Outlet />
    </>
  );
}

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    // Pantalla de error propia (y recarga sola si es una versión vieja de la app).
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <Home /> },

      // Versión en español: las mismas páginas con URLs en español. El idioma
      // sale de la URL (src/i18n/lang.js).
      { path: PATHS_ES.home, element: <Home /> },
      { path: PATHS_ES.horseback, element: <LazyPage><ToursPage /></LazyPage> },
      { path: PATHS_ES.tours, element: <LazyPage><SelecTour /></LazyPage> },
      { path: PATHS_ES.about, element: <LazyPage><AboutUs /></LazyPage> },
      { path: PATHS_ES.services, element: <LazyPage><ServicesPage /></LazyPage> },
      { path: PATHS_ES.contact, element: <LazyPage><ContactPage /></LazyPage> },
      // Reserva y pago en español.
      { path: FLOW_ROUTES.checkout.es, element: <LazyPage><Checkout /></LazyPage> },
      { path: "/es/reseller/:resellerId", element: <LazyPage><ResellerPage /></LazyPage> },
      { path: FLOW_ROUTES.customPayment.es, element: <LazyPage><CustomPaymentPage /></LazyPage> },
      { path: FLOW_ROUTES.tip.es, element: <LazyPage><CustomPaymentPage kind="tip" /></LazyPage> },
      { path: FLOW_ROUTES.service.es, element: <LazyPage><CustomPaymentPage kind="service" /></LazyPage> },
      { path: FLOW_ROUTES.balance.es, element: <LazyPage><CustomPaymentPage kind="balance" /></LazyPage> },
      { path: "/es/link/:linkId", element: <LazyPage><SpecialLinkPage /></LazyPage> },
      { path: "/es/pago/:bookingId", element: <LazyPage><PaymentPage /></LazyPage> },
      { path: "/es/reserva-exitosa/:paymentId", element: <LazyPage><Success /></LazyPage> },

      {
        path: "/checkout",
        element: (
          <LazyPage>
            <Checkout />
          </LazyPage>
        ),
      },
      {
        path: "/reseller/:resellerId",
        element: (
          <LazyPage>
            <ResellerPage />
          </LazyPage>
        ),
      },
      {
        path: "/custom-payment",
        element: (
          <LazyPage>
            <CustomPaymentPage />
          </LazyPage>
        ),
      },
      {
        path: "/tip",
        element: (
          <LazyPage>
            <CustomPaymentPage kind="tip" />
          </LazyPage>
        ),
      },
      {
        path: "/service",
        element: (
          <LazyPage>
            <CustomPaymentPage kind="service" />
          </LazyPage>
        ),
      },
      {
        path: "/pay-balance",
        element: (
          <LazyPage>
            <CustomPaymentPage kind="balance" />
          </LazyPage>
        ),
      },
      {
        path: "/link/:linkId",
        element: (
          <LazyPage>
            <SpecialLinkPage />
          </LazyPage>
        ),
      },
      {
        path: "/payment/:bookingId",
        element: (
          <LazyPage>
            <PaymentPage />
          </LazyPage>
        ),
      },
      {
        path: PATHS.tours,
        element: (
          <LazyPage>
            <SelecTour />
          </LazyPage>
        ),
      },
      // URLs viejas → nuevas (Cloudflare además responde 301 vía public/_redirects)
      { path: "/SelecTour", element: <Navigate to={PATHS.tours} replace /> },
      { path: "/tours", element: <Navigate to={PATHS.horseback} replace /> },
      {
        path: "/success/:paymentId",
        element: (
          <LazyPage>
            <Success />
          </LazyPage>
        ),
      },
      {
        path: "/about",
        element: (
          <LazyPage>
            <AboutUs />
          </LazyPage>
        ),
      },
      {
        path: "/contact",
        element: (
          <LazyPage>
            <ContactPage />
          </LazyPage>
        ),
      },
      {
        path: "/services",
        element: (
          <LazyPage>
            <ServicesPage />
          </LazyPage>
        ),
      },
      {
        path: PATHS.horseback,
        element: (
          <LazyPage>
            <ToursPage />
          </LazyPage>
        ),
      },
      {
        path: PATHS.nightWalk,
        element: (
          <LazyPage>
            <NightWalkPage />
          </LazyPage>
        ),
      },

      {
        path: "/login",
        element: (
          <LazyPage>
            <LoginPage />
          </LazyPage>
        ),
      },

      {
        path: "/asistencia",
        element: (
          <LazyPage>
            <GuiaPortalPage />
          </LazyPage>
        ),
      },

      // Fotos del tour: álbum de un horario (QR del guía / link del correo).
      { path: "/fotos/:token", element: <LazyPage><FotosPage /></LazyPage> },

      // Mensajes: bandeja de correo con clientes (solo con permiso).
      {
        path: "/asistencia/mensajes",
        element: (
          <LazyPage>
            <MensajesPage />
          </LazyPage>
        ),
      },

      // Caballos: encargado de caballos (sesión del portal) y admins.
      {
        path: "/asistencia/caballos",
        element: (
          <LazyPage>
            <CaballosPage />
          </LazyPage>
        ),
      },

      {
        element: <AdminGuard />,
        children: [
          {
            path: "/matamoros",
            element: (
              <LazyPage>
                <AdminPage />
              </LazyPage>
            ),
          },
          {
            path: "/matamoros/reservaciones",
            element: (
              <LazyPage>
                <ReservacionesPage />
              </LazyPage>
            ),
          },
          {
            path: "/matamoros/asistencia",
            element: (
              <LazyPage>
                <AsistenciaPage />
              </LazyPage>
            ),
          },
          {
            path: "/matamoros/guias",
            element: (
              <LazyPage>
                <GuiasPage />
              </LazyPage>
            ),
          },
          {
            path: "/matamoros/slots",
            element: (
              <LazyPage>
                <SlotsPage />
              </LazyPage>
            ),
          },
          {
            path: "/matamoros/resellers",
            element: (
              <LazyPage>
                <ResellersAdminPage />
              </LazyPage>
            ),
          },
          {
            path: "/matamoros/links",
            element: (
              <LazyPage>
                <SpecialLinksAdminPage />
              </LazyPage>
            ),
          },
          {
            path: "/matamoros/finanzas",
            element: (
              <LazyPage>
                <FinanzasPage />
              </LazyPage>
            ),
          },
        ],
      },

      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default router;
