import { useState, useEffect } from "react";
import CalendarPicker from "./CalendarPicker";
import GuestsInput from "./GuestsInput";
import { FiSend } from "react-icons/fi";
import PhoneInput from "../ui/PhoneInput";
import { useCopy } from "../../i18n/lang";

const COPY = {
  en: {
    subject: "Nature Tours Inquiry from Website",
    mail: (f) => ["Client request:", f.message || "", "", "Contact information:", `Phone number: ${f.phone || "Not provided"}`, `Number of people: ${f.people}`],
    kicker: "Send us a message", title: "Contact Us", intro: "Questions, groups or special requests. We're happy to help.",
    name: "Full Name", namePh: "Your full name", email: "Email Address", phone: "Phone Number",
    date: "Date", pick: "Select date", people: "People", comments: "Comments or Reason",
    commentsPh: "Tell us about your ideal experience, questions, or special requests...",
    send: "Send Request", reply: "We will get back to you within 24 hours",
  },
  es: {
    subject: "Consulta desde el sitio web de Nature Tours",
    mail: (f) => ["Consulta del cliente:", f.message || "", "", "Datos de contacto:", `Teléfono: ${f.phone || "No indicado"}`, `Cantidad de personas: ${f.people}`],
    kicker: "Escríbenos", title: "Contáctanos", intro: "Preguntas, grupos o solicitudes especiales. Con gusto te ayudamos.",
    name: "Nombre completo", namePh: "Tu nombre completo", email: "Correo electrónico", phone: "Teléfono",
    date: "Fecha", pick: "Elegir fecha", people: "Personas", comments: "Comentario o motivo",
    commentsPh: "Cuéntanos tu experiencia ideal, tus preguntas o solicitudes especiales...",
    send: "Enviar consulta", reply: "Te respondemos en menos de 24 horas",
  },
};

export default function ContactForm({ onSubmit, initialMessage = "" }) {
  const c = useCopy(COPY);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    date: "",
    people: 1,
    message: initialMessage,
  });

  useEffect(() => {
    if (initialMessage) {
      setForm((s) => ({ ...s, message: initialMessage }));
    }
  }, [initialMessage]);

  const [calendarOpen, setCalendarOpen] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const to = "naturetourslafortuna@gmail.com";
    const subject = encodeURIComponent(c.subject);
    const body = encodeURIComponent(c.mail(form).join("\n"));

    window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
    onSubmit?.(form);
  };

  return (
    <section className="h-full rounded-3xl bg-white p-5 shadow-[0_10px_30px_rgba(6,78,59,0.08)] ring-1 ring-black/5 md:p-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-600/80">{c.kicker}</p>
      <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-900">{c.title}</h2>
      <p className="mt-1 text-sm text-gray-500">{c.intro}</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">{c.name}</label>
          <input
            name="fullName"
            value={form.fullName}
            onChange={handleChange}
            placeholder={c.namePh}
            className="mt-2 w-full rounded-xl border border-transparent bg-[#F5F5F0] px-4 py-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
            required
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">{c.email}</label>
          <input
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder="you@gmail.com"
            className="mt-2 w-full rounded-xl border border-transparent bg-[#F5F5F0] px-4 py-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
            required
          />
        </div>

        <PhoneInput
          id="contact"
          label={c.phone}
          labelClassName="text-xs font-semibold uppercase tracking-wide text-gray-500"
          tone="soft"
          value={form.phone}
          onChange={(phone) => setForm((s) => ({ ...s, phone }))}
        />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">{c.date}</label>
            <button
              type="button"
              onClick={() => setCalendarOpen((v) => !v)}
              className="mt-2 w-full rounded-xl border border-transparent bg-[#F5F5F0] px-4 py-3 text-left text-sm transition hover:bg-emerald-50"
            >
              {form.date ? form.date : c.pick}
            </button>

            {calendarOpen && (
              <div className="mt-3">
                <CalendarPicker
                  selected={form.date}
                  onSelect={(ymd) => {
                    setForm((s) => ({ ...s, date: ymd || "" }));
                    setCalendarOpen(false);
                  }}
                />
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">{c.people}</label>
            <GuestsInput
              value={form.people}
              onChange={(val) => setForm((s) => ({ ...s, people: val }))}
              min={1}
              max={40}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {c.comments}
          </label>
          <textarea
            name="message"
            value={form.message}
            onChange={handleChange}
            placeholder={c.commentsPh}
            rows={4}
            className="mt-2 w-full resize-none rounded-xl border border-transparent bg-[#F5F5F0] px-4 py-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
          />
        </div>

        <button
          type="submit"
          className="group/send mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-emerald-700/25 transition hover:-translate-y-0.5 hover:bg-emerald-800 active:scale-[0.98]"
        >
          {c.send}
          <FiSend className="h-4 w-4 transition-transform group-hover/send:translate-x-0.5" />
        </button>

        <p className="text-center text-xs text-gray-400">
          {c.reply}
        </p>
      </form>
    </section>
  );
}
