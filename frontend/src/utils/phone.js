// src/utils/phone.js
import { isValidPhoneNumber, parsePhoneNumberFromString } from "libphonenumber-js";
export const COMPANY_WHATSAPP_E164 = "50661824352";

// Convierte un teléfono guardado en BD (8 dígitos de Costa Rica, sin código
// de país) a formato E.164 para wa.me. Si no hay teléfono, cae al de la
// empresa.
export function toWhatsAppE164(phone, fallback = COMPANY_WHATSAPP_E164) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.length === 8) return `506${digits}`;
  return digits || fallback;
}

/**
 * Callable? (the country picker in PhoneInput stores E.164: +50688888888).
 * With a known country, libphonenumber decides; otherwise 8 to 15 digits.
 */
export function isPhoneValid(v) {
  const s = String(v ?? "").trim();
  if (!s.startsWith("+")) return false;
  const n = parsePhoneNumberFromString(s);
  if (n?.country) return isValidPhoneNumber(s);
  const d = s.replace(/\D/g, "").length;
  return d >= 8 && d <= 15;
}
