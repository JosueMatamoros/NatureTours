// Fuente única de SEO por página: la usan el sitio (useSEO), el prerender
// (scripts/prerender.mjs) y el sitemap. JS puro (sin JSX) para poder
// importarlo desde Node.

export const SITE_URL = "https://naturetourslafortuna.com";

// La caminata nocturna todavía no se vende ("Coming soon"). Mientras sea
// false, su página existe pero no se indexa ni va al sitemap/menú.
export const NIGHT_WALK_LIVE = false;

export const PATHS = {
  home: "/",
  horseback: "/horseback-riding-la-fortuna",
  nightWalk: "/night-walk-la-fortuna",
  tours: "/la-fortuna-tours",
  about: "/about",
  services: "/services",
  contact: "/contact",
};

// Versión en español: mismas páginas, con URLs propias en español (mejor
// para búsquedas en español) bajo /es/. El inicio es "/es/" (Cloudflare lo
// sirve como es/index.html).
export const PATHS_ES = {
  home: "/es/",
  horseback: "/es/cabalgata-la-fortuna",
  nightWalk: "/es/caminata-nocturna-la-fortuna",
  tours: "/es/tours-la-fortuna",
  about: "/es/nosotros",
  services: "/es/servicios",
  contact: "/es/contacto",
};

export const PATHS_BY_LANG = { en: PATHS, es: PATHS_ES };

/** pathFor("about", "es") → "/es/nosotros" */
export const pathFor = (key, lang = "en") => (PATHS_BY_LANG[lang] ?? PATHS)[key];

/** "/es/" y "/es" son la misma ruta; "/" se queda igual. */
export const normPath = (p) => String(p || "/").replace(/\/+$/, "") || "/";

// Pasos de reserva y pago (no se indexan ni se prerenderizan). `:id` es el
// id del booking, pago, reseller o link.
export const FLOW_ROUTES = {
  checkout: { en: "/checkout", es: "/es/reservar" },
  payment: { en: "/payment/:id", es: "/es/pago/:id" },
  success: { en: "/success/:id", es: "/es/reserva-exitosa/:id" },
  reseller: { en: "/reseller/:id", es: "/es/reseller/:id" },
  link: { en: "/link/:id", es: "/es/link/:id" },
  customPayment: { en: "/custom-payment", es: "/es/pago-personalizado" },
  tip: { en: "/tip", es: "/es/propina" },
  service: { en: "/service", es: "/es/servicio" },
  balance: { en: "/pay-balance", es: "/es/pagar-saldo" },
};

/** flowPath("payment", "es", 42) → "/es/pago/42" */
export const flowPath = (name, lang = "en", id = "") =>
  (FLOW_ROUTES[name][lang] ?? FLOW_ROUTES[name].en).replace(":id", encodeURIComponent(String(id)));

function flowAlternate(pathname, toLang) {
  const n = normPath(pathname);
  for (const name of Object.keys(FLOW_ROUTES)) {
    for (const pattern of Object.values(FLOW_ROUTES[name])) {
      const re = new RegExp(`^${pattern.replace(":id", "([^/]+)")}$`);
      const m = n.match(re);
      if (m) return flowPath(name, toLang, m[1] ? decodeURIComponent(m[1]) : "");
    }
  }
  return null;
}

// Páginas que todavía no tienen su versión en español (no se ofrece el cambio).
const NOT_TRANSLATED = ["nightWalk"];

/** La misma página en el otro idioma, o null si la ruta no tiene versión. */
export function alternatePath(pathname, toLang) {
  const n = normPath(pathname);
  for (const lang of Object.keys(PATHS_BY_LANG)) {
    const key = Object.keys(PATHS_BY_LANG[lang]).find(
      (k) => !NOT_TRANSLATED.includes(k) && normPath(PATHS_BY_LANG[lang][k]) === n,
    );
    if (key) return pathFor(key, toLang);
  }
  return flowAlternate(pathname, toLang);
}

// Rutas viejas → nuevas (301 en Cloudflare vía public/_redirects y
// redirección en el cliente).
export const LEGACY_REDIRECTS = {
  "/tours": PATHS.horseback,
  "/SelecTour": PATHS.tours,
};

export const PAGES = {
  home: {
    path: PATHS.home,
    title: "Horseback Riding in La Fortuna, Costa Rica | Nature Tours",
    description:
      "Family-owned horseback riding tours in La Fortuna near Arenal Volcano: forest trails, river crossings and fresh fruit. Rated 5.0 on Google. From $60 — book online.",
    image: "/og-image.webp",
    changefreq: "weekly",
    priority: "1.0",
  },
  horseback: {
    path: PATHS.horseback,
    title: "Horseback Riding La Fortuna – River Crossing Tour | From $60",
    description:
      "2-hour horseback riding tour in La Fortuna near Arenal Volcano: rainforest trails, local farms and river crossings. Beginners and kids welcome. Adults $60, kids $40.",
    image: "/tours/bento/kids-river.webp",
    changefreq: "weekly",
    priority: "0.9",
  },
  nightWalk: {
    path: PATHS.nightWalk,
    title: "Night Walk Tour in La Fortuna – Frogs & Wildlife | $55",
    description:
      "Guided 2-hour night walk in La Fortuna, Costa Rica: look for red-eyed tree frogs and nocturnal wildlife with a local bilingual guide. Flashlight included. 6pm and 8pm.",
    image: "/tours/AgalychnisCallidryas.webp",
    changefreq: "weekly",
    priority: "0.8",
  },
  tours: {
    path: PATHS.tours,
    title: "La Fortuna Tours – Horseback Riding near Arenal | Nature Tours",
    description:
      "Tours in La Fortuna, Costa Rica by a local family: horseback riding with river crossings near Arenal Volcano, plus partner tours to the volcano, waterfall and hanging bridges.",
    image: "/og-image.webp",
    changefreq: "weekly",
    priority: "0.8",
  },
  about: {
    path: PATHS.about,
    title: "About Us – Family-Owned Horse Tours in La Fortuna | Nature Tours",
    description:
      "Meet the family behind Nature Tours La Fortuna: local guides and well-cared-for horses near Arenal Volcano, sharing authentic Costa Rican experiences.",
    image: "/aboutUs/about-main.webp",
    changefreq: "monthly",
    priority: "0.7",
  },
  services: {
    path: PATHS.services,
    title: "Services & Accommodation near Arenal | Nature Tours La Fortuna",
    description:
      "Rural lodging, villas and houses near Arenal Volcano. Combine your horseback riding tour with a stay surrounded by nature in La Fortuna.",
    image: "/houses/villaAurora/villa1.webp",
    changefreq: "monthly",
    priority: "0.6",
  },
  contact: {
    path: PATHS.contact,
    title: "Contact & Directions | Nature Tours La Fortuna",
    description:
      "Book your horseback riding tour in La Fortuna. WhatsApp for quick answers and directions: a few minutes from downtown La Fortuna on Route 702.",
    image: "/og-image.webp",
    changefreq: "monthly",
    priority: "0.7",
  },
};

// Lo mismo en español. Títulos y descripciones escritos para las búsquedas
// en español ("cabalgata La Fortuna", "tour a caballo", "paseo a caballo").
export const PAGES_ES = {
  home: {
    path: PATHS_ES.home,
    title: "Cabalgatas en La Fortuna, Costa Rica | Nature Tours",
    description:
      "Cabalgatas familiares en La Fortuna, cerca del Volcán Arenal: senderos de bosque, cruce de ríos y fruta fresca. 5.0 en Google. Desde $60, reserva en línea.",
    image: "/og-image.webp",
    changefreq: "weekly",
    priority: "0.9",
  },
  horseback: {
    path: PATHS_ES.horseback,
    title: "Cabalgata en La Fortuna con cruce de río | Desde $60",
    description:
      "Tour a caballo de 2 horas en La Fortuna, cerca del Volcán Arenal: senderos de bosque, fincas locales y cruce de ríos. Ideal para principiantes y niños. Adultos $60, niños $40.",
    image: "/tours/bento/kids-river.webp",
    changefreq: "weekly",
    priority: "0.8",
  },
  nightWalk: {
    path: PATHS_ES.nightWalk,
    title: "Caminata nocturna en La Fortuna: ranas y fauna | $55",
    description:
      "Caminata nocturna guiada de 2 horas en La Fortuna, Costa Rica: busca ranas de ojos rojos y fauna nocturna con un guía local bilingüe. Linterna incluida.",
    image: "/tours/AgalychnisCallidryas.webp",
    changefreq: "weekly",
    priority: "0.7",
  },
  tours: {
    path: PATHS_ES.tours,
    title: "Tours en La Fortuna: cabalgatas cerca del Arenal | Nature Tours",
    description:
      "Tours en La Fortuna, Costa Rica, de una familia local: cabalgata con cruce de río cerca del Volcán Arenal y tours de socios al volcán, la catarata y los puentes colgantes.",
    image: "/og-image.webp",
    changefreq: "weekly",
    priority: "0.7",
  },
  about: {
    path: PATHS_ES.about,
    title: "Nosotros: cabalgatas familiares en La Fortuna | Nature Tours",
    description:
      "Conoce a la familia detrás de Nature Tours La Fortuna: guías locales y caballos bien cuidados cerca del Volcán Arenal, compartiendo experiencias auténticas de Costa Rica.",
    image: "/aboutUs/about-main.webp",
    changefreq: "monthly",
    priority: "0.6",
  },
  services: {
    path: PATHS_ES.services,
    title: "Servicios y hospedaje cerca del Arenal | Nature Tours La Fortuna",
    description:
      "Hospedaje rural, villas y casas cerca del Volcán Arenal. Combina tu cabalgata con una estadía rodeada de naturaleza en La Fortuna.",
    image: "/houses/villaAurora/villa1.webp",
    changefreq: "monthly",
    priority: "0.5",
  },
  contact: {
    path: PATHS_ES.contact,
    title: "Contacto y cómo llegar | Nature Tours La Fortuna",
    description:
      "Reserva tu cabalgata en La Fortuna. Escríbenos por WhatsApp para respuestas rápidas y cómo llegar: a pocos minutos del centro de La Fortuna, sobre la Ruta 702.",
    image: "/og-image.webp",
    changefreq: "monthly",
    priority: "0.6",
  },
};

export const PAGES_BY_LANG = { en: PAGES, es: PAGES_ES };

const LIVE_KEYS = ["home", "horseback", "tours", "about", "services", "contact"];
const EN_ONLY_KEYS = NIGHT_WALK_LIVE ? ["nightWalk"] : [];

// Páginas que se prerenderizan (HTML completo para Google) y van al sitemap,
// en los dos idiomas. Cada una sabe su idioma y su versión en el otro.
export const PRERENDERED_PAGES = [
  ...["en", "es"].flatMap((lang) =>
    LIVE_KEYS.map((key) => ({
      ...PAGES_BY_LANG[lang][key],
      key,
      lang,
      alternates: { en: PAGES[key].path, es: PAGES_ES[key].path },
    })),
  ),
  // La caminata nocturna aún no tiene versión en español.
  ...EN_ONLY_KEYS.map((key) => ({ ...PAGES[key], key, lang: "en", alternates: { en: PAGES[key].path } })),
];

// Para comparar con location.pathname: sin la barra final ("/es/" → "/es").
export const PRERENDERED_PATHS = PRERENDERED_PAGES.map((p) => normPath(p.path));

export const absUrl = (p) => (p === "/" ? `${SITE_URL}/` : `${SITE_URL}${p}`);
