// src/components/payment/PayPalCheckout.jsx
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { useState } from "react";
import { upsertCustomer } from "../../../services/customers.api";
import { validateBooking } from "../../../services/bookings.api";
import { useLang } from "../../i18n/lang";

const PAYPAL_CLIENT_ID = import.meta.env.VITE_PAYPAL_CLIENT_ID;

export default function PayPalCheckout({
  bookingId,
  mode,
  amount,
  description,
  onSuccess,
  customerPayload,
  onCustomerId,
  mustBlockPay = false,
  onTimeout,
}) {
  const [status, setStatus] = useState("idle");
  const es = useLang() === "es";

  if (!PAYPAL_CLIENT_ID) {
    console.error("PayPal Client ID not defined");
    return <p>{es ? "Error en la configuración del pago" : "Payment configuration error"}</p>;
  }

  return (
    <div style={{ maxWidth: 420 }}>
      <PayPalScriptProvider
        options={{
          clientId: PAYPAL_CLIENT_ID,
          currency: "USD",
          intent: "capture",
          // Botones de PayPal en español en /es/... OJO: es_XC lo rechaza el SDK ("Invalid country for locale") y no salen los botones; es_ES sí carga (revisado 1 ene 2027).
          ...(es && { locale: "es_ES" }),
        }}
      >
        <PayPalButtons
          disabled={mustBlockPay}
          style={{ layout: "vertical" }}
          createOrder={async (data, actions) => {
            setStatus("creating");

            let payload;
            try {
              payload = await validateBooking(bookingId);
            } catch (err) {
              setStatus("error");
              throw err;
            }

            if (!payload?.ok || payload?.valid !== true) {
              setStatus("error");

              if (payload?.reason === "expired" || payload?.reason === "not_pending") {
                onTimeout?.();
              }

              throw new Error(`Booking not valid: ${payload?.reason || "unknown"}`);
            }

            let customerId;
            try {
              const c = await upsertCustomer({ ...customerPayload, bookingId });
              customerId = c?.id;

              if (!customerId) throw new Error("No customerId returned");
              onCustomerId?.(customerId);
            } catch (e) {
              console.error("Error creating customer:", e);
              setStatus("error");
              throw e;
            }

            return actions.order.create({
              purchase_units: [
                {
                  description,
                  // Identifica la orden como de NatureTours (la app de PayPal
                  // la comparte otro negocio) y permite que el webhook
                  // registre el pago si el navegador no alcanza a avisar.
                  custom_id: `nt|${bookingId}|${mode}|${customerId}`,
                  amount: {
                    currency_code: "USD",
                    value: Number(amount).toFixed(2),
                  },
                },
              ],
            });
          }}
          onApprove={async (data, actions) => {
            setStatus("capturing");

            const details = await actions.order.capture();
            const capture =
              details?.purchase_units?.[0]?.payments?.captures?.[0] ?? null;

            const summary = {
              paypalOrderId: details?.id ?? null,
              paypalCaptureId: capture?.id ?? null,
              amount: capture?.amount?.value ? Number(capture.amount.value) : null,
              currency:
                capture?.amount?.currency_code ??
                details?.purchase_units?.[0]?.amount?.currency_code ??
                "USD",
              status: (capture?.status ?? details?.status ?? "").toLowerCase(),
            };

            setStatus("paid");
            onSuccess?.(summary);
          }}
          onCancel={() => setStatus("cancelled")}
          onError={(err) => {
            console.error("PayPal error:", err);
            setStatus("error");
          }}
        />
      </PayPalScriptProvider>
    </div>
  );
}
