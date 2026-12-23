/**
 * NatureTours — Ingesta de reservas OTA (GetYourGuide / Viator) a la BD,
 * y de los pagos de las OTAs, que se anotan solos en Finanzas → Pagos de las
 * OTAs y se revisan contra el sistema (correo + notificación):
 *   - Viator: pago semanal ("Payment Advice", Excel adjunto), reserva por reserva.
 *   - GetYourGuide: pago mensual ("Your payment is confirmed"), total del mes.
 *
 * Cómo usarlo:
 *  1. Entrá a https://script.google.com  (con la cuenta naturetourslafortuna@gmail.com).
 *  2. Nuevo proyecto → pegá este código.
 *  3. Cambiá BACKEND_URL por la URL real del backend en Render y TOKEN por el
 *     valor de OTA_INGEST_TOKEN (el mismo que está en el backend).
 *  4. Ejecutá `procesarOTA` una vez (autorizá los permisos de Gmail).
 *  5. Disparadores (reloj) → agregá un trigger de tiempo: `procesarOTA` cada 5 min.
 *
 * Marca los correos ya enviados con la etiqueta "OTA-Procesado" para no repetir.
 */

var BACKEND_URL = "https://TU-BACKEND.onrender.com/api/ota/inbound";
var TOKEN = "PEGAR_OTA_INGEST_TOKEN_AQUI";
var LABEL = "OTA-Procesado";

function procesarOTA() {
  var label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);

  // Reservas/cancelaciones de GYG/Viator y pagos de Viator y GYG, sin procesar,
  // últimos 7 días. (Los pagos de GYG vienen de notification.getyourguide.com.)
  var query =
    "(from:notification.getyourguide.com OR from:t1.viator.com OR from:chargebacks@viator.com " +
    "OR from:finance@viator.com) " +
    "-label:" + LABEL + " newer_than:7d";

  var threads = GmailApp.search(query, 0, 30);

  threads.forEach(function (thread) {
    var msgs = thread.getMessages();
    var okAll = true;

    msgs.forEach(function (msg) {
      var payload = {
        from: msg.getFrom(),
        subject: msg.getSubject(),
        // getBody() = HTML. GetYourGuide manda HTML puro (sin texto plano) y
        // getPlainBody() lo desarma mal; el backend ya sabe leer el HTML.
        body: msg.getBody(),
      };
      // Pago de Viator: el detalle viene en el Excel adjunto.
      if (/finance@viator\.com/i.test(payload.from)) {
        payload.attachments = msg.getAttachments()
          .filter(function (a) { return /\.xlsx$/i.test(a.getName()); })
          .map(function (a) { return { name: a.getName(), data: Utilities.base64Encode(a.getBytes()) }; });
      }
      try {
        var resp = UrlFetchApp.fetch(BACKEND_URL, {
          method: "post",
          contentType: "application/json",
          headers: { "x-ota-token": TOKEN },
          payload: JSON.stringify(payload),
          muteHttpExceptions: true,
        });
        var ignored = false;
        try { ignored = JSON.parse(resp.getContentText()).ignored === true; } catch (e) {}
        if (resp.getResponseCode() >= 300) {
          okAll = false;
          Logger.log("Error %s: %s", resp.getResponseCode(), resp.getContentText());
        } else if (ignored && /GYG[A-Z0-9]{6,}|BR-\d+/i.test(payload.subject)) {
          // Trae referencia de reserva pero el backend no la pudo leer: no la
          // etiquetamos, para que se reintente cuando se arregle el parser.
          okAll = false;
          Logger.log("NO LEÍDO (se reintenta): %s", payload.subject);
        } else {
          Logger.log("OK: %s → %s", msg.getSubject(), resp.getContentText());
        }
      } catch (e) {
        okAll = false;
        Logger.log("Fetch error: " + e);
      }
    });

    // Solo marcamos como procesado si TODO el thread se envió bien.
    if (okAll) thread.addLabel(label);
  });
}

/**
 * Rellenar precios de reservas OTA que ya estaban en el sistema (una sola vez).
 * Re-envía los correos de reserva ya procesados con `backfill: true`: el
 * backend SOLO completa el precio de reservas que existen. No crea reservas,
 * no cancela y no manda notificaciones. Se puede correr las veces que haga falta.
 */
function rellenarPrecios() {
  var query =
    "(from:notification.getyourguide.com OR from:t1.viator.com) newer_than:400d " +
    "-subject:cancel -subject:cancelado -subject:cancelación -subject:canceled";
  var start = 0, page = 50, enviados = 0, rellenados = 0;
  while (true) {
    var threads = GmailApp.search(query, start, page);
    if (!threads.length) break;
    threads.forEach(function (thread) {
      thread.getMessages().forEach(function (msg) {
        if (!/GYG[A-Z0-9]{6,}|BR-\d+/i.test(msg.getSubject())) return;
        var resp = UrlFetchApp.fetch(BACKEND_URL, {
          method: "post",
          contentType: "application/json",
          headers: { "x-ota-token": TOKEN },
          payload: JSON.stringify({
            from: msg.getFrom(), subject: msg.getSubject(), body: msg.getBody(), backfill: true,
          }),
          muteHttpExceptions: true,
        });
        enviados++;
        if (/price-filled|email-filled/.test(resp.getContentText())) rellenados++;
      });
    });
    start += page;
  }
  Logger.log("Listo: %s correos revisados, %s reservas completadas (precio o correo).", enviados, rellenados);
}

/**
 * ─── Mensajes de clientes → bandeja de la app ─────────────────────────────────
 * Manda a la app los correos de personas (y las respuestas enviadas desde
 * Gmail) para verlos y responderlos en /asistencia/mensajes. El backend
 * descarta lo automático y no repite nada (dedup por Message-ID).
 *
 * Disparadores (reloj) → agregá un trigger de tiempo: `sincronizarMensajes`
 * cada 1 minuto (así el aviso al celular llega ~1 min después del correo).
 * Solo busca lo nuevo desde la última corrida, así que casi siempre termina en
 * menos de un segundo. La primera vez trae los últimos 14 días.
 */
function sincronizarMensajes() {
  var props = PropertiesService.getScriptProperties();
  var since = Number(props.getProperty("MAIL_SINCE") || 0) || (Date.now() - 14 * 24 * 3600 * 1000);
  var startedAt = Date.now();
  // after:<segundos> = solo lo que llegó desde la última corrida (con 10 min de margen).
  var afterSec = Math.floor((since - 10 * 60 * 1000) / 1000);
  var url = BACKEND_URL.replace(/\/api\/ota\/inbound$/, "/api/mail/inbound");

  // Sin reservas/pagos de las OTAs (ya los lee procesarOTA), sin promociones ni redes.
  var query =
    "after:" + afterSec + " -in:spam -in:trash -category:promotions -category:social " +
    "-from:notification.getyourguide.com -from:t1.viator.com -from:finance@viator.com " +
    "-from:chargebacks@viator.com";

  var batch = [];
  var start = 0;
  while (start < 300) {
    var threads = GmailApp.search(query, start, 50);
    if (!threads.length) break;
    threads.forEach(function (thread) {
      if (thread.getLastMessageDate().getTime() < since - 10 * 60 * 1000) return;
      thread.getMessages().forEach(function (msg) {
        if (msg.getDate().getTime() < since - 10 * 60 * 1000) return;
        if (msg.isDraft && msg.isDraft()) return;
        batch.push({
          gmailThreadId: thread.getId(),
          gmailId: msg.getId(),
          rfcId: msg.getHeader("Message-ID") || "",
          from: msg.getFrom(),
          replyTo: msg.getReplyTo(),
          to: msg.getTo(),
          subject: msg.getSubject(),
          date: msg.getDate().toISOString(),
          body: msg.getPlainBody().slice(0, 30000),
          attachments: msg.getAttachments({ includeInlineImages: false }).length,
          bulk: !!msg.getHeader("List-Unsubscribe"),
        });
      });
    });
    start += 50;
  }

  for (var i = 0; i < batch.length; i += 40) {
    var resp = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: { "x-ota-token": TOKEN },
      payload: JSON.stringify({ messages: batch.slice(i, i + 40) }),
      muteHttpExceptions: true,
    });
    if (resp.getResponseCode() !== 200) {
      Logger.log("Error %s: %s", resp.getResponseCode(), resp.getContentText());
      return; // no avanza MAIL_SINCE: se reintenta en la próxima corrida
    }
    Logger.log(resp.getContentText());
  }
  props.setProperty("MAIL_SINCE", String(startedAt));
}
