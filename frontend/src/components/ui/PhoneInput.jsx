import { useMemo, useRef, useState } from "react";
import { FiChevronDown, FiSearch } from "react-icons/fi";
import { AsYouType, getCountries, getCountryCallingCode, parsePhoneNumberFromString } from "libphonenumber-js";
import Dropdown from "./Dropdown";
import { isPhoneValid } from "../../utils/phone";
import { useLang } from "../../i18n/lang";

/**
 * Phone number with its country: the flag and code come from the picker, the
 * number is typed the way it's dialed there and formats itself as you type
 * («8888 8888», «(555) 123-4567»). The value passed to `onChange` is E.164
 * («+50688888888»): what we dial or open in WhatsApp.
 *
 * «Other» is for a country that isn't listed or an odd number: typed in full,
 * with + and the code.
 */

/** Where most of our guests come from, on top. */
const COMMON = ["US", "CA", "CR", "GB", "DE", "FR", "ES", "NL", "IT", "CH", "MX", "AU", "IL", "AR", "CO"];
const DEFAULT_COUNTRY = "CR";
const OTHER = "other";

const flag = (c) => String.fromCodePoint(...[...c.toUpperCase()].map((l) => 0x1f1e6 + l.charCodeAt(0) - 65));
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

function regionNames(lang = "en") {
  try { return new Intl.DisplayNames([lang], { type: "region" }); } catch { return null; }
}

const UI = {
  en: { country: "Country", other: "Other", change: "Change", number: "Number", dropdown: "Phone country", where: "Where is your number from?", search: "Search country or code", searchAria: "Search country", common: "Most common", all: "All countries", notListed: "Not listed. Use “Other”.", otherFull: "Other: I'll type the full number" },
  es: { country: "País", other: "Otro", change: "Cambiar", number: "Número", dropdown: "País del teléfono", where: "¿De dónde es tu número?", search: "Busca país o código", searchAria: "Buscar país", common: "Más comunes", all: "Todos los países", notListed: "No aparece. Usa “Otro”.", otherFull: "Otro: escribo el número completo" },
};

function read(value) {
  const n = value ? parsePhoneNumberFromString(value) : undefined;
  if (n?.country) return { country: n.country, number: new AsYouType(n.country).input(n.nationalNumber) };
  if (String(value ?? "").trim().startsWith("+")) return { country: OTHER, number: value.trim() };
  // An old local number (8 digits, Costa Rica) still opens in CR.
  return { country: DEFAULT_COUNTRY, number: value ? new AsYouType(DEFAULT_COUNTRY).input(String(value).replace(/\D/g, "")) : "" };
}

const TONES = {
  // Checkout: white box with a gray border.
  plain: "border-gray-200 bg-white focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10",
  // Contact page: the soft beige fields.
  soft: "border-transparent bg-[#F5F5F0] focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-500/10",
};

export default function PhoneInput({
  id, label, value, onChange, onBlur, error = false, hint = "", tone = "plain", labelClassName = "block text-sm font-semibold text-gray-800",
}) {
  const initial = useMemo(() => read(value), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [country, setCountry] = useState(initial.country);
  const [number, setNumber] = useState(initial.number);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef(null);
  const lang = useLang();
  const ui = UI[lang];
  const names = useMemo(() => regionNames(lang), [lang]);
  const nameOf = (c) => names?.of(c) ?? c;

  /** What's stored: E.164 when it parses; otherwise + code + digits. */
  const save = (c, text) => {
    if (c === OTHER) {
      const digits = text.replace(/\D/g, "");
      return onChange(digits ? `+${digits}` : "");
    }
    const digits = text.replace(/\D/g, "");
    if (!digits) return onChange("");
    const n = parsePhoneNumberFromString(digits, c);
    onChange(n ? n.number : `+${getCountryCallingCode(c)}${digits}`);
  };

  const type = (text) => {
    if (country === OTHER) {
      setNumber(text.replace(/[^\d+\s()-]/g, ""));
      return save(OTHER, text);
    }
    // Pasted a number with + : find its country.
    if (text.trim().startsWith("+")) {
      const n = parsePhoneNumberFromString(text);
      if (n?.country) {
        setCountry(n.country);
        setNumber(new AsYouType(n.country).input(n.nationalNumber));
        return onChange(n.number);
      }
    }
    // While deleting, don't reformat (otherwise the parenthesis can't be deleted).
    // (Deleting = the new digits are the start of the old ones; a pasted number is formatted.)
    const newDigits = text.replace(/\D/g, "");
    const deleting = text.length < number.length && number.replace(/\D/g, "").startsWith(newDigits);
    const formatted = deleting ? text : new AsYouType(country).input(newDigits);
    setNumber(formatted);
    save(country, formatted);
  };

  const choose = (c) => {
    setCountry(c);
    setOpen(false);
    setQuery("");
    const digits = number.replace(/\D/g, "");
    const n = c === OTHER ? (value || "+") : digits ? new AsYouType(c).input(digits) : "";
    setNumber(n);
    save(c, n);
    requestAnimationFrame(() => input.current?.focus());
  };

  const list = useMemo(() => {
    const q = plain(query.trim());
    const all = getCountries()
      .map((c) => ({ c, n: nameOf(c), code: getCountryCallingCode(c) }))
      .filter((x) => !q || plain(x.n).includes(q) || `+${x.code}`.includes(q.replace(/^\+?/, "+")) || x.c.toLowerCase() === q);
    const common = COMMON.map((c) => all.find((x) => x.c === c)).filter(Boolean);
    const rest = all.filter((x) => !COMMON.includes(x.c)).sort((a, b) => a.n.localeCompare(b.n, "en"));
    return { common: q ? [] : common, rest: q ? [...common, ...rest] : rest };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, names]);

  const invalid = error || (number.replace(/\D/g, "").length >= 6 && !!value && !isPhoneValid(value));
  const help = invalid
    ? country === OTHER
      ? "Include + and the country code."
      : `This doesn't look like a ${nameOf(country)} number. Check the country or the number.`
    : hint;

  const row = (x) => (
    <li key={x.c}>
      <button
        type="button"
        onClick={() => choose(x.c)}
        aria-current={country === x.c || undefined}
        className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[15px] transition-colors duration-100 hover:bg-emerald-50 ${country === x.c ? "bg-emerald-50 font-semibold text-emerald-800" : "text-gray-900"}`}
      >
        <span className="text-xl leading-none" aria-hidden>{flag(x.c)}</span>
        <span className="min-w-0 flex-1 truncate">{x.n}</span>
        <span className="tabular-nums text-gray-500">+{x.code}</span>
      </button>
    </li>
  );

  return (
    <div>
      <label htmlFor={`phone-${id}`} className={labelClassName}>{label}</label>
      <div className="relative">
        <div className={`mt-2 flex h-12 w-full items-stretch overflow-hidden rounded-xl border transition-[border-color,box-shadow,background-color] duration-150 ${
          invalid ? "border-red-400 bg-white ring-4 ring-red-500/10" : TONES[tone]
        }`}>
          <button
            type="button"
            onClick={() => setOpen((a) => !a)}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-label={`${ui.country}: ${country === OTHER ? ui.other : nameOf(country)}. ${ui.change}`}
            className="flex min-w-[5.5rem] shrink-0 cursor-pointer items-center justify-center gap-1.5 border-r border-black/5 bg-emerald-50/70 px-2.5 text-[15px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-50"
          >
            {country === OTHER ? (
              <span className="text-sm">{ui.other}</span>
            ) : (
              <>
                <span className="text-xl leading-none" aria-hidden>{flag(country)}</span>
                <span className="tabular-nums">+{getCountryCallingCode(country)}</span>
              </>
            )}
            <FiChevronDown className="h-3.5 w-3.5 text-gray-500" aria-hidden />
          </button>
          <input
            ref={input}
            id={`phone-${id}`}
            type="tel"
            inputMode="tel"
            autoComplete={country === OTHER ? "tel" : "tel-national"}
            value={number}
            onChange={(e) => type(e.target.value)}
            onBlur={onBlur}
            placeholder={country === OTHER ? "+00 000 000 0000" : country === "US" || country === "CA" ? "(555) 123-4567" : country === "CR" ? "8888 8888" : ui.number}
            maxLength={24}
            aria-invalid={invalid || undefined}
            aria-describedby={help ? `phone-help-${id}` : undefined}
            className="min-w-0 flex-1 bg-transparent px-3.5 text-base tabular-nums text-gray-900 outline-none placeholder:text-gray-400 sm:text-sm"
          />
        </div>

        <Dropdown open={open} onClose={() => { setOpen(false); setQuery(""); }} label={ui.dropdown} title={ui.where} className="sm:w-[22rem]">
          <div className="flex max-h-[min(26rem,70dvh)] flex-col">
            <div className="p-3 pb-2">
              <div className="flex h-11 items-center gap-2 rounded-xl bg-gray-100 px-3">
                <FiSearch className="h-4 w-4 text-gray-500" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={ui.search}
                  aria-label={ui.searchAria}
                  className="min-w-0 flex-1 bg-transparent text-base text-gray-900 outline-none placeholder:text-gray-400"
                />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
              {list.common.length > 0 && (
                <>
                  <p className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700">{ui.common}</p>
                  <ul>{list.common.map(row)}</ul>
                  <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-700">{ui.all}</p>
                </>
              )}
              <ul>{list.rest.map(row)}</ul>
              {list.rest.length === 0 && <p className="px-3 py-3 text-sm text-gray-500">{ui.notListed}</p>}
            </div>
            <div className="border-t border-gray-100 p-2">
              <button
                type="button"
                onClick={() => choose(OTHER)}
                className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-[15px] hover:bg-emerald-50 ${country === OTHER ? "bg-emerald-50 font-semibold text-emerald-800" : "text-gray-900"}`}
              >
                <span className="text-xl leading-none" aria-hidden>🌐</span>
                <span className="flex-1">{ui.otherFull}</span>
              </button>
            </div>
          </div>
        </Dropdown>
      </div>
      {help ? <p id={`phone-help-${id}`} className={`mt-2 text-xs ${invalid ? "font-medium text-red-600" : "text-gray-500"}`}>{help}</p> : null}
    </div>
  );
}
