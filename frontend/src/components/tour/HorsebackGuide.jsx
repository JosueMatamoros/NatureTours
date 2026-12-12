import { Link } from "react-router-dom";
import { FiClock, FiDollarSign, FiMapPin, FiUsers, FiSun, FiCheck, FiArrowRight } from "react-icons/fi";
import { useFaqs } from "../../sections/FAQSection";
import { SITE_URL, absUrl, PAGES, PAGES_ES, PATHS_BY_LANG, NIGHT_WALK_LIVE } from "../../seo/seoData";
import { useLang, useCopy, usePaths, useBookUrl } from "../../i18n/lang";

// Contenido de la página de la cabalgata, en secciones para intercalarlas con
// fotos (patrón "storytelling": intro → capítulos del recorrido → detalles →
// visita). Datos reales de la operación (horarios, precios, recorrido).


const eyebrow = "text-sm font-semibold uppercase tracking-widest text-emerald-600";
const h2 = "mt-1 text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl";
const body = "text-lg leading-relaxed text-gray-600";
const section = "mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8";

function JsonLd() {
  const lang = useLang();
  const es = lang === "es";
  const page = (es ? PAGES_ES : PAGES).horseback;
  const P = PATHS_BY_LANG[lang];
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "TouristTrip",
      name: es ? "Cabalgata en La Fortuna con cruce de río" : "Horseback Riding Tour in La Fortuna with River Crossings",
      inLanguage: lang,
      description: page.description,
      url: absUrl(page.path),
      image: `${SITE_URL}${page.image}`,
      touristType: es ? ["Familias", "Principiantes", "Amantes de la naturaleza"] : ["Families", "Beginners", "Nature lovers"],
      provider: { "@type": "LocalBusiness", "@id": `${SITE_URL}/#business`, name: "Nature Tours La Fortuna", url: `${SITE_URL}/` },
      offers: [
        { "@type": "Offer", name: es ? "Adulto (13+)" : "Adult (13+)", price: "60", priceCurrency: "USD", url: absUrl(page.path), availability: "https://schema.org/InStock" },
        { "@type": "Offer", name: es ? "Niño (4–12)" : "Child (4–12)", price: "40", priceCurrency: "USD", url: absUrl(page.path), availability: "https://schema.org/InStock" },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: es ? "Inicio" : "Home", item: absUrl(P.home) },
        { "@type": "ListItem", position: 2, name: es ? "Tours en La Fortuna" : "La Fortuna Tours", item: absUrl(P.tours) },
        { "@type": "ListItem", position: 3, name: es ? "Cabalgata en La Fortuna" : "Horseback Riding in La Fortuna", item: absUrl(page.path) },
      ],
    },
  ];
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}

// ── 1. Intro + datos clave ─────────────────────────────────────────────────
const FACT_ICONS = [FiClock, FiSun, FiDollarSign, FiUsers];

const INTRO = {
  en: {
    eyebrow: "Horseback riding near Arenal Volcano",
    title: "A relaxed ride through La Fortuna's forests and rivers",
    text: [
      "Our horseback riding tour in La Fortuna is a two-hour ride run by a local family, just a few minutes from downtown and close to Arenal Volcano. You ride calm, well-trained horses along forest trails and local farms, stop by the rivers and, when conditions allow, cross them on horseback.",
      "It's made for everyone — first-time riders, families with kids and experienced riders who want a quieter, more authentic experience. You choose where to stop, so the ride is as calm or as adventurous as you like.",
    ],
    glance: "The tour at a glance",
    facts: [
      ["Duration", "About 2 hours"],
      ["Departures", "8:00 am · 12:00 pm · 3:00 pm"],
      ["Price", "Adults $60 · Kids $40"],
      ["Level", "Beginners & kids welcome"],
    ],
    where: "A few minutes from downtown La Fortuna, on Route 702 toward Chachagua. Under 4 ride free with an adult.",
    cta: "Check availability",
  },
  es: {
    eyebrow: "Cabalgata cerca del Volcán Arenal",
    title: "Una cabalgata tranquila por los bosques y ríos de La Fortuna",
    text: [
      "Nuestra cabalgata en La Fortuna es un recorrido de dos horas guiado por una familia local, a pocos minutos del centro y cerca del Volcán Arenal. Montas caballos mansos y bien entrenados por senderos de bosque y fincas locales, paras en los ríos y, cuando las condiciones lo permiten, los cruzas a caballo.",
      "Es para todos: quienes montan por primera vez, familias con niños y jinetes con experiencia que buscan algo más tranquilo y auténtico. Tú decides dónde parar, así que el paseo puede ser tan relajado o tan aventurero como quieras.",
    ],
    glance: "El tour en breve",
    facts: [
      ["Duración", "Unas 2 horas"],
      ["Salidas", "8:00 a. m. · 12:00 m. · 3:00 p. m."],
      ["Precio", "Adultos $60 · Niños $40"],
      ["Nivel", "Principiantes y niños bienvenidos"],
    ],
    where: "A pocos minutos del centro de La Fortuna, sobre la Ruta 702 hacia Chachagua. Menores de 4 años montan gratis con un adulto.",
    cta: "Ver disponibilidad",
  },
};

export function HorsebackIntro() {
  const c = useCopy(INTRO);
  const BOOK_URL = useBookUrl();
  return (
    <section className={section}>
      <JsonLd />
      <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:items-center">
        <div>
          <p className={eyebrow}>{c.eyebrow}</p>
          <h2 className={h2}>{c.title}</h2>
          <div className={`mt-5 space-y-4 ${body}`}>
            {c.text.map((t) => <p key={t}>{t}</p>)}
          </div>
        </div>

        <div className="rounded-3xl bg-emerald-50 p-5 sm:p-6 ring-1 ring-emerald-100">
          <p className="text-sm font-bold uppercase tracking-wider text-emerald-800">{c.glance}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {c.facts.map(([label, value], i) => {
              const Ico = FACT_ICONS[i];
              return (
                <div key={label} className="rounded-2xl bg-white p-4 shadow-sm">
                  <Ico className="h-5 w-5 text-emerald-600" aria-hidden />
                  <dt className="mt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
                  <dd className="mt-0.5 font-bold leading-snug text-gray-900">{value}</dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-4 flex items-start gap-2 text-sm text-emerald-900">
            <FiMapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {c.where}
          </p>
          <Link
            to={BOOK_URL}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
          >
            {c.cta} <FiArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ── 2. Capítulos del recorrido (zigzag foto / texto) ─────────────────────────
const CHAPTER_IMAGES = [
  "/tours/story/meet-your-horse.webp",
  "/tours/story/forest-trail.webp",
  "/tours/story/river-crossing.webp",
];

const STORY = {
  en: {
    eyebrow: "Your ride, step by step",
    title: "What to expect on the tour",
    chapters: [
      {
        alt: "Child feeding a horse before a horseback riding tour in La Fortuna",
        kicker: "Steps 1–2",
        title: "Arrive, taste local flavors and meet your horse",
        text: [
          "Before the ride we offer a light snack with fresh tropical fruit or local treats, plus natural juices or local liqueurs to taste, depending on availability.",
          "Your guide explains how to handle the horse — it's simple and easy to learn — and helps everyone get comfortable before setting off.",
        ],
      },
      {
        alt: "Riders on a forest trail during a horseback riding tour near Arenal Volcano",
        kicker: "Step 3",
        title: "Forest trails and local farms",
        text: [
          "The route combines wide gravel paths with narrower trails through the forest and passes local farms, where you may spot wildlife and see rural Costa Rica up close.",
        ],
      },
      {
        alt: "Couple crossing a river on horseback in La Fortuna, Costa Rica",
        kicker: "Steps 4–5",
        title: "Rivers and river crossings",
        text: [
          "We stop to enjoy the scenery and relax by the rivers. When conditions allow, the tour includes river crossings on horseback — one of our guests' favorite moments.",
          "You set the pace: the ride lasts about two hours, a little longer if you take more breaks and photo stops along the way.",
        ],
      },
    ],
  },
  es: {
    eyebrow: "Tu cabalgata, paso a paso",
    title: "Qué esperar del tour",
    chapters: [
      {
        alt: "Niño dándole de comer a un caballo antes de una cabalgata en La Fortuna",
        kicker: "Pasos 1–2",
        title: "Llega, prueba sabores locales y conoce a tu caballo",
        text: [
          "Antes de salir ofrecemos una merienda ligera con fruta tropical fresca o bocadillos locales, además de jugos naturales o licores locales para probar, según disponibilidad.",
          "Tu guía te explica cómo manejar el caballo (es sencillo y fácil de aprender) y ayuda a que todos se sientan cómodos antes de arrancar.",
        ],
      },
      {
        alt: "Jinetes en un sendero de bosque durante una cabalgata cerca del Volcán Arenal",
        kicker: "Paso 3",
        title: "Senderos de bosque y fincas locales",
        text: [
          "La ruta combina caminos anchos de lastre con senderos más angostos dentro del bosque y pasa por fincas locales, donde puedes ver fauna y conocer de cerca la Costa Rica rural.",
        ],
      },
      {
        alt: "Pareja cruzando un río a caballo en La Fortuna, Costa Rica",
        kicker: "Pasos 4–5",
        title: "Ríos y cruce de ríos",
        text: [
          "Paramos para disfrutar el paisaje y descansar a la orilla de los ríos. Cuando las condiciones lo permiten, el tour incluye cruzar ríos a caballo, uno de los momentos favoritos de nuestros visitantes.",
          "El ritmo lo pones tú: la cabalgata dura unas dos horas, un poco más si haces más pausas y paradas para fotos en el camino.",
        ],
      },
    ],
  },
};

export function HorsebackStory() {
  const c = useCopy(STORY);
  return (
    <section className="bg-stone-50">
      <div className={section}>
        <div className="max-w-2xl">
          <p className={eyebrow}>{c.eyebrow}</p>
          <h2 className={h2}>{c.title}</h2>
        </div>

        <div className="mt-10 space-y-12 sm:space-y-16">
          {c.chapters.map((ch, i) => (
            <article key={ch.title} className="grid items-center gap-6 md:grid-cols-2 md:gap-12">
              <div className={i % 2 === 1 ? "md:order-2" : ""}>
                <img
                  src={CHAPTER_IMAGES[i]}
                  alt={ch.alt}
                  width="750"
                  height="1000"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full rounded-3xl object-cover shadow-[0_20px_50px_rgba(0,0,0,0.12)] md:aspect-[4/5]"
                />
              </div>
              <div>
                <p className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-800">
                  {ch.kicker}
                </p>
                <h3 className="mt-3 text-2xl font-extrabold text-gray-900 sm:text-3xl">{ch.title}</h3>
                <div className={`mt-3 space-y-3 ${body}`}>
                  {ch.text.map((t) => <p key={t}>{t}</p>)}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── 3. Estilos de ruta + comparación con la catarata ────────────────────────
const ROUTES = {
  en: {
    eyebrow: "Choose your style",
    title: "Relaxed ride or a bit more adventure",
    relaxed: ["Relaxed route", "Wide, easy trails at a calm pace — ideal for beginners, kids and anyone who wants to enjoy the rivers and the photos without rushing."],
    adventure: ["More adventure", "Narrower forest trails with some muddy sections and, when the weather allows, extra trails and river crossings."],
    vsTitle: "River crossing ride or waterfall ride?",
    vs1: "Many horseback tours in La Fortuna ride to the La Fortuna Waterfall; those are usually longer half-day trips. Ours is about two hours on our own trails, with river stops and crossings, local farms and forest — no long transfer and no rush.",
    vs2: "It fits easily into a day in Arenal: ride in the morning and visit the waterfall, the hot springs or the hanging bridges in the afternoon.",
    night: ["Want something different at night? Try our", "night walk in La Fortuna", "."],
    alt: "Rider crossing a river on horseback in La Fortuna, Costa Rica",
  },
  es: {
    eyebrow: "Elige tu estilo",
    title: "Un paseo tranquilo o un poco más de aventura",
    relaxed: ["Ruta tranquila", "Senderos anchos y fáciles a paso calmado: ideal para principiantes, niños y quien quiera disfrutar los ríos y las fotos sin prisa."],
    adventure: ["Más aventura", "Senderos de bosque más angostos, con algunos tramos de barro y, cuando el clima lo permite, senderos extra y cruce de ríos."],
    vsTitle: "¿Cabalgata con cruce de río o a la catarata?",
    vs1: "Muchas cabalgatas en La Fortuna van hasta la Catarata La Fortuna; suelen ser paseos más largos, de medio día. La nuestra dura unas dos horas en nuestros propios senderos, con paradas y cruces de río, fincas locales y bosque: sin traslados largos y sin prisa.",
    vs2: "Encaja fácil en un día en el Arenal: monta a caballo en la mañana y visita la catarata, las aguas termales o los puentes colgantes en la tarde.",
    night: ["¿Quieres algo distinto en la noche? Prueba nuestra", "caminata nocturna en La Fortuna", "."],
    alt: "Jinete cruzando un río a caballo en La Fortuna, Costa Rica",
  },
};

export function HorsebackRoutes() {
  const c = useCopy(ROUTES);
  const P = usePaths();
  return (
    <section className={section}>
      <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <p className={eyebrow}>{c.eyebrow}</p>
          <h2 className={h2}>{c.title}</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {[c.relaxed, c.adventure].map(([title, text]) => (
              <div key={title} className="rounded-2xl border border-gray-200 p-5">
                <h3 className="text-lg font-extrabold text-gray-900">{title}</h3>
                <p className="mt-2 leading-relaxed text-gray-600">{text}</p>
              </div>
            ))}
          </div>

          <h3 className="mt-10 text-2xl font-extrabold text-gray-900">{c.vsTitle}</h3>
          <div className={`mt-3 space-y-3 ${body}`}>
            <p>{c.vs1}</p>
            <p>
              {c.vs2}
              {NIGHT_WALK_LIVE && (
                <>
                  {" "}{c.night[0]}{" "}
                  <Link to={P.nightWalk} className="font-semibold text-emerald-700 underline underline-offset-2">
                    {c.night[1]}
                  </Link>
                  {c.night[2]}
                </>
              )}
            </p>
          </div>
        </div>
        <img
          src="/tours/story/river-ride.webp"
          alt={c.alt}
          width="1200"
          height="800"
          loading="lazy"
          decoding="async"
          className="aspect-[4/3] w-full rounded-3xl object-cover shadow-[0_20px_50px_rgba(0,0,0,0.12)]"
        />
      </div>
    </section>
  );
}

// ── 4. Niños y principiantes ─────────────────────────────────────────────────
const KIDS = {
  en: {
    eyebrow: "Families welcome",
    title: "Horseback riding with kids and beginners",
    alt: "Kids riding horses on a family horseback riding tour in La Fortuna",
    points: [
      "No previous riding experience needed — the guide teaches you before starting.",
      "Kids 4–12 ride their own horse for $40; babies under 4 ride with an adult for free.",
      "We recommend age 12 for kids to ride fully on their own; parents always decide.",
      "Calm, gentle horses and mostly easy trails, with a guide with you at all times.",
      "The tour runs in light rain too — riding the forest in the rain is a special experience.",
    ],
  },
  es: {
    eyebrow: "Familias bienvenidas",
    title: "Cabalgata con niños y principiantes",
    alt: "Niños montando a caballo en una cabalgata familiar en La Fortuna",
    points: [
      "No necesitas experiencia: el guía te enseña antes de empezar.",
      "Los niños de 4 a 12 años montan su propio caballo por $40; los bebés menores de 4 van gratis con un adulto.",
      "Recomendamos 12 años para que un niño monte completamente solo; los padres siempre deciden.",
      "Caballos tranquilos y mansos, senderos mayormente fáciles y un guía contigo en todo momento.",
      "El tour también sale con lluvia ligera: recorrer el bosque bajo la lluvia es una experiencia especial.",
    ],
  },
};

export function HorsebackKids() {
  const c = useCopy(KIDS);
  return (
    <section className="bg-emerald-50/60">
      <div className={section}>
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <img
            src="/tours/story/kids-ride.webp"
            alt={c.alt}
            width="1200"
            height="800"
            loading="lazy"
            decoding="async"
            className="order-2 aspect-[4/3] w-full rounded-3xl object-cover shadow-[0_20px_50px_rgba(0,0,0,0.12)] lg:order-1"
          />
          <div className="order-1 lg:order-2">
            <p className={eyebrow}>{c.eyebrow}</p>
            <h2 className={h2}>{c.title}</h2>
            <ul className="mt-6 space-y-3 text-lg text-gray-700">
              {c.points.map((t) => (
                <li key={t} className="flex gap-3">
                  <FiCheck className="mt-1.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── 5. Cómo llegar + FAQ + reserva ───────────────────────────────────────────
const VISIT = {
  en: {
    eyebrow: "Plan your visit",
    title: "How to get here",
    text: "We are a few minutes from downtown La Fortuna, San Carlos. From the central park, take Route 702 south toward Chachagua and look for the Nature Tours La Fortuna sign.",
    map: "Directions and map",
    faq: "Horseback riding in La Fortuna — FAQ",
    ready: "Ready to ride in La Fortuna?",
    prices: "Adults $60 · Kids $40 · Under 4 free. Departures at 8:00 am, 12:00 pm and 3:00 pm.",
    book: "Book your ride",
    meet: "Meet our family & horses",
  },
  es: {
    eyebrow: "Planea tu visita",
    title: "Cómo llegar",
    text: "Estamos a pocos minutos del centro de La Fortuna, San Carlos. Desde el parque central, toma la Ruta 702 hacia el sur, en dirección a Chachagua, y busca el rótulo de Nature Tours La Fortuna.",
    map: "Indicaciones y mapa",
    faq: "Cabalgata en La Fortuna: preguntas frecuentes",
    ready: "¿Listo para cabalgar en La Fortuna?",
    prices: "Adultos $60 · Niños $40 · Menores de 4 gratis. Salidas a las 8:00 a. m., 12:00 m. y 3:00 p. m.",
    book: "Reserva tu cabalgata",
    meet: "Conoce a nuestra familia y caballos",
  },
};

export function HorsebackVisit() {
  const c = useCopy(VISIT);
  const BOOK_URL = useBookUrl();
  const P = usePaths();
  const faqs = useFaqs();
  return (
    <section className={section}>
      <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <p className={eyebrow}>{c.eyebrow}</p>
          <h2 className={h2}>{c.title}</h2>
          <p className={`mt-4 ${body}`}>{c.text}</p>
          <Link to={P.contact} className="mt-4 inline-flex items-center gap-2 font-semibold text-emerald-700 hover:text-emerald-800">
            {c.map} <FiArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <div>
          <h2 className="text-2xl font-extrabold text-gray-900 sm:text-3xl">{c.faq}</h2>
          <div className="mt-4 divide-y divide-gray-200 rounded-2xl border border-gray-200 bg-white">
            {faqs.map((f) => (
              <details key={f.question} className="group px-5 py-4">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-semibold text-gray-900">
                  <h3 className="text-base">{f.question}</h3>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-600 text-white transition-transform group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-3 leading-relaxed text-gray-600">{f.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </div>

      {/* Reserva final */}
      <div className="mt-14 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 to-emerald-900 p-8 text-center text-white sm:p-12">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{c.ready}</h2>
        <p className="mx-auto mt-3 max-w-xl text-emerald-100">{c.prices}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link to={BOOK_URL} className="rounded-full bg-white px-7 py-3 text-sm font-bold text-emerald-800 shadow-sm transition hover:bg-emerald-50">
            {c.book}
          </Link>
          <Link to={P.about} className="rounded-full px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/40 transition hover:bg-white/10">
            {c.meet}
          </Link>
        </div>
      </div>
    </section>
  );
}

export default HorsebackIntro;
