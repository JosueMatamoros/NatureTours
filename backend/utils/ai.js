// IA para la bandeja de Mensajes (Claude Haiku 5.5: barato y suficiente para traducir).
//  - readMessage(): detecta el idioma de un correo; si no es español, lo traduce al español.
//  - prepareReply(): deja nuestra respuesta en el idioma de la conversación
//    (inglés por defecto): si ya está en ese idioma solo corrige la ortografía,
//    si no, la traduce.
// Requiere ANTHROPIC_API_KEY (Render). Sin la clave, aiReady() es false y la
// app no muestra estas opciones.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-haiku-5-5";
let client = null;

export const aiReady = () => !!process.env.ANTHROPIC_API_KEY;
const getClient = () => (client ||= new Anthropic());

const BUSINESS = "Nature Tours La Fortuna, a family-run horseback riding tour business in La Fortuna, Costa Rica";
const KEEP = "Keep names, booking codes, dates, times, prices, links, emails and phone numbers exactly as written. Keep line breaks.";

const fail = (message, status) => Object.assign(new Error(message), { status });

async function askJson(system, content, schema) {
  if (!aiReady()) throw fail("La IA no está configurada (falta ANTHROPIC_API_KEY)", 503);
  let res;
  try {
    res = await getClient().messages.create({
      model: MODEL,
      max_tokens: 8000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: String(content).slice(0, 20000) }],
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw fail("La IA está ocupada, intenta de nuevo en un momento", 429);
    if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message)) throw fail("La cuenta de Claude no tiene saldo", 503);
    if (err instanceof Anthropic.AuthenticationError) throw fail("La clave de la IA no es válida", 503);
    if (err instanceof Anthropic.APIError) throw fail("La IA no respondió, intenta de nuevo", 502);
    throw fail("No se pudo contactar la IA", 502);
  }
  if (res.stop_reason === "refusal") throw fail("La IA no pudo procesar este texto", 422);
  if (res.stop_reason === "max_tokens") throw fail("El texto es demasiado largo para la IA", 422);
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try { return JSON.parse(text); } catch { throw fail("La IA devolvió una respuesta inválida", 502); }
}

const READ_SCHEMA = {
  type: "object",
  properties: {
    language: { type: "string", description: "ISO 639-1 code of the message language, e.g. en, es, fr" },
    spanish: { type: "string", description: "Spanish translation, or empty string if the message is already in Spanish" },
  },
  required: ["language", "spanish"],
  additionalProperties: false,
};

// → { lang: "en", translation: "…" }  (translation = "" si ya está en español)
export async function readMessage(body) {
  const r = await askJson(
    `You help the Spanish-speaking staff of ${BUSINESS} read customer emails.
Detect the language of the email. If it is Spanish, return an empty "spanish". Otherwise translate it into natural Latin American Spanish. ${KEEP}`,
    body,
    READ_SCHEMA,
  );
  const lang = String(r.language || "").toLowerCase().slice(0, 5) || "en";
  return { lang, translation: lang === "es" ? "" : String(r.spanish || "").trim() };
}

const REPLY_SCHEMA = {
  type: "object",
  properties: {
    draft_language: { type: "string", description: "ISO 639-1 code of the draft as written" },
    final: { type: "string", description: "The message ready to send, in the target language" },
    action: { type: "string", enum: ["proofread", "translated"] },
  },
  required: ["draft_language", "final", "action"],
  additionalProperties: false,
};

// target: "en" | "es" → { final, action: "proofread" | "translated", draftLang }
export async function prepareReply(draft, target = "en") {
  const lang = target === "es" ? "Spanish" : "English";
  const r = await askJson(
    `You help the staff of ${BUSINESS} write email replies to customers. The conversation is in ${lang}, so the message must be sent in ${lang}.
- If the draft is already in ${lang}: fix only spelling, accents, punctuation and grammar. Keep the wording and tone. action = "proofread".
- If the draft is in another language: translate it into natural, friendly ${lang}${lang === "Spanish" ? " (Latin American)" : ""}. action = "translated".
Never add information, promises or offers that are not in the draft. ${KEEP}`,
    draft,
    REPLY_SCHEMA,
  );
  const final = String(r.final || "").trim();
  if (!final) throw fail("La IA no devolvió texto", 502);
  return { final, action: r.action === "translated" ? "translated" : "proofread", draftLang: String(r.draft_language || "").toLowerCase() };
}
