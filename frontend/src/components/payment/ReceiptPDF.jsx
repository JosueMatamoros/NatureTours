import { FiDownload } from "react-icons/fi";
import { useLang, localeOf } from "../../i18n/lang";
import { formatTime, guestsText, plural } from "../../i18n/format";
import { TOURS } from "../../data/tours";

const T = {
  en: {
    title: "Receipt - Nature Tours", confirmed: "✓ Payment Confirmed", customer: "Customer", name: "Name", phone: "Phone",
    details: "Booking Details", tour: "Tour", date: "Date", time: "Time", people: "People",
    payInfo: "Payment Information", payType: "Payment Type", full: "Full Payment", deposit: "20% Deposit",
    special: "Special price", adults: "Adults", children: "Children", babies: "Babies", free: "Free", perPerson: "Price per person",
    paid: "Amount Paid", remaining: "Remaining balance to pay on tour day:", refs: "Reference IDs", purchase: "Purchase ID",
    thanks: "Thank you for choosing Nature Tours!", arrive: "Please arrive 15 minutes before your scheduled time.",
    questions: "Questions? Contact us at info@naturetours.com", button: "Download PDF Receipt",
  },
  es: {
    title: "Recibo - Nature Tours", confirmed: "✓ Pago confirmado", customer: "Cliente", name: "Nombre", phone: "Teléfono",
    details: "Detalles de la reserva", tour: "Tour", date: "Fecha", time: "Hora", people: "Personas",
    payInfo: "Información del pago", payType: "Tipo de pago", full: "Pago completo", deposit: "Adelanto del 20%",
    special: "Precio especial", adults: "Adultos", children: "Niños", babies: "Bebés", free: "Gratis", perPerson: "Precio por persona",
    paid: "Monto pagado", remaining: "Saldo por pagar el día del tour:", refs: "Referencias", purchase: "ID de compra",
    thanks: "¡Gracias por elegir Nature Tours!", arrive: "Llega 15 minutos antes de la hora de tu tour.",
    questions: "¿Preguntas? Escríbenos a info@naturetours.com", button: "Descargar recibo en PDF",
  },
};

export default function ReceiptPDF({ receipt }) {
  const lang = useLang();
  const t = T[lang];
  const tourLabel = lang === "es" ? (/night/i.test(receipt.tour || "") ? TOURS[1].es.name : TOURS[2].es.name) : receipt.tour;
  const generatePDF = () => {
    const adults = Number(receipt.adults ?? 0);
    const children = Number(receipt.children ?? 0);
    const babies = Number(receipt.babies ?? 0);
    const hasBreakdown = adults + children + babies > 0;

    const adultPrice = Number(receipt.pricePerPerson);
    const childPrice = Number(receipt.childPrice ?? receipt.pricePerPerson);

    // Subtotal real de la BD; fallback para recibos antiguos sin desglose
    const subtotal = Number.isFinite(Number(receipt.subtotal))
      ? Number(receipt.subtotal)
      : receipt.pricePerPerson * receipt.personas;
    const remaining = receipt.mode === "deposit" ? subtotal - receipt.amount : 0;

    const peopleText = hasBreakdown
      ? guestsText({ adults, children, babies }, lang)
      : plural(receipt.personas, "guest", lang);

    const fecha = new Date(receipt.fecha).toLocaleDateString(localeOf(lang), {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    });

    const content = `
      <!DOCTYPE html>
      <html lang="${lang}">
      <head>
        <meta charset="UTF-8">
        <title>${t.title}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          @page { margin: 15mm; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            padding: 20px;
            color: #1f2937;
            max-width: 600px;
            margin: 0 auto;
          }
          .header { text-align: center; margin-bottom: 24px; }
          .logo-img { width: 80px; height: auto; margin-bottom: 8px; }
          .logo-text { font-size: 22px; font-weight: bold; color: #047857; margin-bottom: 4px; }
          .success-badge {
            display: inline-block;
            background: #d1fae5;
            color: #047857;
            padding: 8px 16px;
            border-radius: 8px;
            font-weight: 600;
            margin: 16px 0;
          }
          .section {
            background: #f9fafb;
            border: 1px solid #e5e7eb;
            border-radius: 12px;
            padding: 16px;
            margin-bottom: 14px;
          }
          .section-title {
            font-size: 14px;
            font-weight: 600;
            color: #6b7280;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 16px;
          }
          .row {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #e5e7eb;
          }
          .row:last-child { border-bottom: none; }
          .row-label { color: #6b7280; font-size: 14px; }
          .row-value { font-weight: 600; color: #1f2937; font-size: 14px; }
          .payment-section { background: #ecfdf5; border-color: #a7f3d0; }
          .payment-badge {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 6px;
            font-size: 12px;
            font-weight: 600;
          }
          .badge-full { background: #d1fae5; color: #047857; }
          .badge-deposit { background: #fef3c7; color: #92400e; }
          .total-row { font-size: 18px; }
          .total-row .row-value { color: #047857; font-size: 18px; }
          .remaining { color: #92400e; font-size: 13px; margin-top: 8px; }
          .footer {
            text-align: center;
            margin-top: 20px;
            padding-top: 16px;
            border-top: 1px solid #e5e7eb;
            color: #9ca3af;
            font-size: 11px;
          }
          .id-box {
            background: #f3f4f6;
            padding: 8px 12px;
            border-radius: 6px;
            font-family: monospace;
            font-size: 12px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <img src="/logo.webp" alt="Nature Tours" class="logo-img" />
          <div class="logo-text">Nature Tours</div>
          <div class="success-badge">${t.confirmed}</div>
        </div>

        ${(receipt.customerName || receipt.customerPhone) ? `
        <div class="section">
          <div class="section-title">${t.customer}</div>
          ${receipt.customerName ? `
          <div class="row">
            <span class="row-label">${t.name}</span>
            <span class="row-value">${receipt.customerName}</span>
          </div>
          ` : ''}
          ${receipt.customerPhone ? `
          <div class="row">
            <span class="row-label">${t.phone}</span>
            <span class="row-value">${receipt.customerPhone}</span>
          </div>
          ` : ''}
        </div>
        ` : ''}

        <div class="section">
          <div class="section-title">${t.details}</div>
          <div class="row">
            <span class="row-label">${t.tour}</span>
            <span class="row-value">${tourLabel}</span>
          </div>
          <div class="row">
            <span class="row-label">${t.date}</span>
            <span class="row-value">${fecha}</span>
          </div>
          <div class="row">
            <span class="row-label">${t.time}</span>
            <span class="row-value">${formatTime(receipt.hora.slice(0, 5), lang)}</span>
          </div>
          <div class="row">
            <span class="row-label">${t.people}</span>
            <span class="row-value">${peopleText}</span>
          </div>
        </div>

        <div class="section payment-section">
          <div class="section-title">${t.payInfo}</div>
          <div class="row">
            <span class="row-label">${t.payType}</span>
            <span class="row-value">
              <span class="payment-badge ${receipt.mode === 'full' ? 'badge-full' : 'badge-deposit'}">
                ${receipt.mode === 'full' ? t.full : t.deposit}
              </span>
            </span>
          </div>
          ${receipt.customPrice ? `
          <div class="row">
            <span class="row-label">${t.special}</span>
            <span class="row-value">$${subtotal.toFixed(2)}</span>
          </div>
          ` : hasBreakdown ? `
          <div class="row">
            <span class="row-label">${t.adults} (${adults} × $${adultPrice.toFixed(2)})</span>
            <span class="row-value">$${(adults * adultPrice).toFixed(2)}</span>
          </div>
          ${children > 0 ? `
          <div class="row">
            <span class="row-label">${t.children} (${children} × $${childPrice.toFixed(2)})</span>
            <span class="row-value">$${(children * childPrice).toFixed(2)}</span>
          </div>
          ` : ''}
          ${babies > 0 ? `
          <div class="row">
            <span class="row-label">${t.babies} (${babies})</span>
            <span class="row-value">${t.free}</span>
          </div>
          ` : ''}
          ` : `
          <div class="row">
            <span class="row-label">${t.perPerson}</span>
            <span class="row-value">$${adultPrice.toFixed(2)}</span>
          </div>
          `}
          <div class="row">
            <span class="row-label">Subtotal</span>
            <span class="row-value">$${subtotal.toFixed(2)}</span>
          </div>
          <div class="row total-row">
            <span class="row-label">${t.paid}</span>
            <span class="row-value">$${receipt.amount.toFixed(2)}</span>
          </div>
          ${receipt.mode === 'deposit' ? `
          <div class="remaining">
            ⚠️ ${t.remaining} <strong>$${remaining.toFixed(2)}</strong>
          </div>
          ` : ''}
        </div>

        <div class="section">
          <div class="section-title">${t.refs}</div>
          <div class="row">
            <span class="row-label">${t.purchase}</span>
            <span class="row-value"><span class="id-box">${receipt.reservaId}</span></span>
          </div>
          ${receipt.paypalCaptureId ? `
          <div class="row">
            <span class="row-label">PayPal ID</span>
            <span class="row-value"><span class="id-box">${receipt.paypalCaptureId}</span></span>
          </div>
          ` : ''}
        </div>

        <div class="footer">
          <p>${t.thanks}</p>
          <p style="margin-top: 8px;">${t.arrive}</p>
          <p style="margin-top: 16px;">${t.questions}</p>
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank');
    printWindow.document.write(content);
    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  return (
    <button
      onClick={generatePDF}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3d5a3d] py-3 font-semibold text-white hover:bg-[#2f4a2f] transition-colors"
    >
      <FiDownload />
      {t.button}
    </button>
  );
}
