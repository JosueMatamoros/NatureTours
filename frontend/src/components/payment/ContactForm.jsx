import { FiUser, FiMail } from "react-icons/fi";
import PhoneInput from "../ui/PhoneInput";
import { useLang } from "../../i18n/lang";

const UI = {
  en: {
    name: "Full name", namePh: "Your full name", nameErr: "The name can only contain letters and spaces (no numbers or symbols).",
    phone: "Phone number", phoneHint: "Optional · we'll use it to reach you by call or WhatsApp.",
    email: "Email address", emailPh: "you@email.com", emailErr: "Enter a valid email like", emailEx: "name@domain.com",
  },
  es: {
    name: "Nombre completo", namePh: "Tu nombre completo", nameErr: "El nombre solo puede tener letras y espacios (sin números ni símbolos).",
    phone: "Teléfono", phoneHint: "Opcional · lo usamos para llamarte o escribirte por WhatsApp.",
    email: "Correo electrónico", emailPh: "tu@correo.com", emailErr: "Escribe un correo válido, como", emailEx: "nombre@dominio.com",
  },
};

export default function ContactForm({
  fullName,
  setFullName,
  phone,
  setPhone,
  email,
  setEmail,
  setTouched,
  fullNameValid,
  phoneValid,
  emailValid,
  inputClass,
  showError,
}) {
  const ui = UI[useLang()];
  return (
    <div className="px-8 pb-6 ">
      {/* Full Name */}
      <label className="block text-sm font-semibold text-gray-800">
        {ui.name} <span className="text-red-500">*</span>
      </label>
      <div className={inputClass(fullNameValid, showError("fullName"))}>
        <FiUser className="h-5 w-5 text-gray-400" />
        <input
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
          placeholder={ui.namePh}
          className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 outline-none"
          autoComplete="name"
          inputMode="text"
        />
      </div>
      {showError("fullName") && !fullNameValid ? (
        <p className="mt-2 text-xs text-red-600">
          {ui.nameErr}
        </p>
      ) : null}

      {/* Phone: country picker + number, stored as E.164 (+50688888888). */}
      <div className="mt-5">
        <PhoneInput
          id="checkout"
          label={ui.phone}
          value={phone}
          onChange={(v) => {
            setPhone(v);
            // Marked as touched while typing so the number is sent with the booking.
            setTouched((t) => (t.phone ? t : { ...t, phone: true }));
          }}
          onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
          error={showError("phone") && !phoneValid}
          hint={ui.phoneHint}
        />
      </div>

      {/* Email */}
      <label className="mt-5 block text-sm font-semibold text-gray-800">
        {ui.email} <span className="text-red-500">*</span>
      </label>
      <div className={inputClass(emailValid, showError("email"))}>
        <FiMail className="h-5 w-5 text-gray-400" />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          placeholder={ui.emailPh}
          className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 outline-none"
          autoComplete="email"
          inputMode="email"
        />
      </div>
      {showError("email") && !emailValid ? (
        <p className="mt-2 text-xs text-red-600">
          {ui.emailErr}{" "}
          <span className="font-semibold">{ui.emailEx}</span>.
        </p>
      ) : null}
    </div>
  );
}
