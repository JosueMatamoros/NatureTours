import { useState, useEffect } from "react";
import { HiPlus, HiMinus } from "react-icons/hi2";
import { useLang } from "../i18n/lang";

export const FAQS = [
  {
    question: "Is prior horseback riding experience required?",
    answer:
      "No prior experience is required. Before the tour begins, the guide will explain how to handle the horse, which is very simple and easy to learn. The tour is suitable for beginners, including people with no previous riding experience and children.",
  },
  {
    question: "Is the horseback riding tour suitable for kids?",
    answer:
      "Yes, the tour is fully suitable for children. We recommend an age of 12 years old for kids to ride on their own horse. However, the final decision is always up to the parents, and children may ride independently or together with an adult.",
  },
  {
    question: "Do children pay a different price for the tour?",
    answer:
      "Yes. Adults (13 and older) pay $60, children from 4 to 12 years old ride their own horse and pay $40, and babies under 4 ride together with an adult at no cost.",
  },
  {
    question: "Is the horseback riding tour safe?",
    answer:
      "The tour is very safe. All horses are well trained, calm, and gentle. Most of the trails are easy and relaxed, which makes the risk of accidents very low. Guests are accompanied by a guide at all times during the experience.",
  },
  {
    question: "What will we see during the horseback riding tour?",
    answer:
      "During the tour, you will enjoy beautiful landscapes including forests, rivers, and open countryside. You may see domestic animals and, with some luck, local wildlife. The tour includes stops at locations chosen by the guests, and we highly recommend stopping near the rivers to relax and enjoy the scenery.",
  },
  {
    question: "How long does the horseback riding tour last?",
    answer:
      "The horseback riding tour is planned to last approximately 2 hours, including safety instructions and the route itself, always at a relaxed pace. However, guests control the rhythm of the tour. Depending on how many breaks or photo stops you choose to take, the tour can be extended and last longer.",
  },
  {
    question: "What should I wear for the horseback riding tour?",
    answer:
      "We recommend wearing comfortable clothing, long pants, and closed-toe shoes such as hiking shoes or boots. Sunscreen and insect repellent are highly recommended. We also suggest bringing extra clothing, especially if you plan to stop near the river.",
  },
  {
    question: "What happens if it rains?",
    answer:
      "The tour operates normally in rainy conditions. In fact, we consider riding through the forest while it is raining to be a unique and special experience. The environment becomes more peaceful, and the landscape looks completely different, making the tour even more relaxing.",
  },
];

// Las mismas preguntas en español (mismo orden).
export const FAQS_ES = [
  {
    question: "¿Se necesita experiencia previa montando a caballo?",
    answer:
      "No se necesita experiencia. Antes de empezar, el guía explica cómo manejar el caballo, que es muy sencillo y fácil de aprender. El tour es apto para principiantes, incluso para personas que nunca han montado y para niños.",
  },
  {
    question: "¿La cabalgata es apta para niños?",
    answer:
      "Sí, el tour es totalmente apto para niños. Recomendamos 12 años como edad para que un niño monte solo en su propio caballo. Aun así, la decisión final siempre es de los padres: los niños pueden ir solos o acompañados por un adulto.",
  },
  {
    question: "¿Los niños pagan un precio diferente?",
    answer:
      "Sí. Los adultos (13 años o más) pagan $60, los niños de 4 a 12 años montan su propio caballo y pagan $40, y los bebés menores de 4 años van con un adulto sin costo.",
  },
  {
    question: "¿Es segura la cabalgata?",
    answer:
      "El tour es muy seguro. Todos los caballos están bien entrenados, son tranquilos y mansos. La mayoría de los senderos son fáciles y relajados, por lo que el riesgo de accidentes es muy bajo. Un guía te acompaña en todo momento.",
  },
  {
    question: "¿Qué vamos a ver durante la cabalgata?",
    answer:
      "Durante el tour disfrutarás paisajes de bosque, ríos y campo abierto. Puedes ver animales de finca y, con un poco de suerte, fauna silvestre. Hacemos paradas en los lugares que elijan los visitantes, y te recomendamos mucho detenerte en los ríos para descansar y disfrutar el paisaje.",
  },
  {
    question: "¿Cuánto dura la cabalgata?",
    answer:
      "La cabalgata dura aproximadamente 2 horas, incluyendo las instrucciones de seguridad y el recorrido, siempre a un ritmo tranquilo. Pero el ritmo lo pones tú: según cuántas pausas o paradas para fotos quieras hacer, el tour puede extenderse y durar un poco más.",
  },
  {
    question: "¿Qué ropa debo usar para la cabalgata?",
    answer:
      "Recomendamos ropa cómoda, pantalón largo y zapatos cerrados, como tenis de montaña o botas. El bloqueador solar y el repelente son muy recomendables. También sugerimos llevar una muda de ropa extra, sobre todo si piensas detenerte en el río.",
  },
  {
    question: "¿Qué pasa si llueve?",
    answer:
      "El tour opera normalmente con lluvia. De hecho, cabalgar por el bosque mientras llueve es una experiencia única y especial: el ambiente se vuelve más tranquilo y el paisaje se ve completamente distinto, lo que hace el recorrido todavía más relajante.",
  },
];

/** Las preguntas frecuentes en el idioma de la página. */
export function useFaqs() {
  return useLang() === "es" ? FAQS_ES : FAQS;
}

function FAQItem({ question, answer }) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-4 py-3 text-left transition-colors"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
          {open ? (
            <HiMinus className="h-4 w-4" />
          ) : (
            <HiPlus className="h-4 w-4" />
          )}
        </span>
        <span className="text-sm font-semibold text-gray-900">{question}</span>
      </button>
      <div
        className={`grid transition-all duration-300 ease-in-out ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <p className="pb-4 pl-11 text-sm leading-relaxed text-gray-600">
            {answer}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function FAQSection() {
  const faqs = useFaqs();
  const es = useLang() === "es";
  useEffect(() => {
    const schema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "inLanguage": es ? "es" : "en",
      "mainEntity": faqs.map(({ question, answer }) => ({
        "@type": "Question",
        "name": question,
        "acceptedAnswer": { "@type": "Answer", "text": answer },
      })),
    };
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "faq-schema";
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);
    return () => document.getElementById("faq-schema")?.remove();
  }, [faqs, es]);

  // Split FAQs into two columns
  const midpoint = Math.ceil(faqs.length / 2);
  const leftColumn = faqs.slice(0, midpoint);
  const rightColumn = faqs.slice(midpoint);

  return (
    <section >
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold text-gray-900 sm:text-4xl">
            {es ? "Preguntas frecuentes" : "Frequently Asked Questions"}
          </h2>
          <p className="mt-3 text-gray-600">
            {es ? "Todo lo que necesitas saber sobre nuestra cabalgata" : "Everything you need to know about our horseback riding tour"}
          </p>
        </div>

        {/* FAQ Grid - 2 columns on desktop */}
        <div className="grid gap-x-12 gap-y-0 md:grid-cols-2">
          <div className="space-y-0">
            {leftColumn.map((faq, i) => (
              <FAQItem key={i} question={faq.question} answer={faq.answer} />
            ))}
          </div>
          <div className="space-y-0">
            {rightColumn.map((faq, i) => (
              <FAQItem key={i} question={faq.question} answer={faq.answer} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
