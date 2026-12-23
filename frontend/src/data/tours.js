// src/data/tours.js
import {
  FiSun,
  FiShield,
  FiCheckCircle,
  FiUsers,
  FiDroplet,
} from "react-icons/fi";
import { IoShirtOutline } from "react-icons/io5";
import { PiPants } from "react-icons/pi";

export const TOURS = {
  1: {
    id: 1,
    name: "Night Walk Tour",
    duration: "2 hours",
    price: 55, // adultos
    childPrice: 45, // niños
    oldPrice: null,
    currency: "$",
    per: "/ person",
    es: {
      name: "Caminata nocturna",
      duration: "2 horas",
      about: [
        "Caminata nocturna guiada para observar la fauna que solo aparece cuando oscurece.",
        "Incluye un guía con experiencia y un recorrido seguro por senderos naturales del bosque.",
      ],
      routes: [
        "Senderos de bosque tropical con paradas de observación en el camino.",
        "Ritmo tranquilo, con explicaciones sobre la flora y fauna locales.",
      ],
      highlights: ["Guía bilingüe", "Linterna incluida", "Observación de fauna"],
      recommendations: [
        ["Protección solar", "Por si llegas temprano."],
        ["Repelente de insectos", "Muy recomendado."],
        ["Zapatos cerrados", "Para caminar cómodo."],
        ["Ropa cómoda", "Ligera, pero que cubra."],
        ["Opcional", "Agua y una capa ligera para la lluvia."],
      ],
    },
    images: [
      "/tours/AgalychnisCallidryas.webp",
    ],
    about: [
      "Guided night walk designed to observe wildlife that only appears after dark.",
      "Includes an experienced guide and a safe walk along natural forest trails.",
    ],
    routes: [
      "Tropical forest trails with observation stops along the way.",
      "Relaxed pace with explanations about local flora and fauna.",
    ],
    highlights: [
      "Bilingual guide",
      "Flashlight included",
      "Wildlife observation",
    ],
    recommendations: [
      {
        icon: FiSun,
        title: "Sun protection",
        text: "In case you arrive early.",
      },
      {
        icon: FiShield,
        title: "Insect repellent",
        text: "Highly recommended.",
      },
      {
        icon: FiCheckCircle,
        title: "Closed-toe shoes",
        text: "For a comfortable walk.",
      },
      {
        icon: FiUsers,
        title: "Comfortable clothing",
        text: "Lightweight, but covering.",
      },
      {
        icon: FiDroplet,
        title: "Optional",
        text: "Water and a light rain jacket.",
      },
    ],
  },

  2: {
    id: 2,
    name: "Horseback Riding Tour",
    capacity: 10,
    duration: "2 hours",
    price: 60, // adultos (13+)
    childPrice: 40, // niños 4–12 años
    // bebés (<4) gratis: van montados con un adulto
    oldPrice: null,
    currency: "$",
    per: "/ person",
    // Textos de la versión en español del sitio (/es/...).
    es: {
      name: "Tour a caballo",
      duration: "2 horas",
      about: [
        "Esta cabalgata dura aproximadamente dos horas, aunque el tiempo exacto puede variar según el ritmo del grupo y el tiempo que pasen disfrutando el paseo, tomando pausas y apreciando la belleza natural de la zona.",
        "Antes de empezar ofrecemos una merienda ligera con fruta fresca o bocadillos locales, además de jugos naturales o licores locales para probar, según disponibilidad. Durante el recorrido hacemos paradas para disfrutar el paisaje, agarrar confianza con los caballos o descansar a la orilla de los ríos.",
      ],
      routes: [
        "El tour recorre distintos tipos de senderos, desde caminos anchos de lastre hasta senderos más angostos dentro del bosque. También pasamos por fincas locales, donde puedes ver fauna y zonas de cultivo.",
        "Tenemos varias opciones de ruta según el clima y nuestras recomendaciones. Algunas son muy tranquilas y otras tienen tramos con más barro para quienes buscan un poco de aventura. Cuando las condiciones lo permiten, se pueden cruzar ríos y explorar senderos extra.",
      ],
      highlights: ["Rutas tranquilas", "Paisajes de bosque", "Cruce de ríos (si el clima lo permite)"],
      recommendations: [
        ["Protección solar", "Bloqueador y una gorra, si quieres."],
        ["Repelente de insectos", "Sobre todo útil en las zonas de bosque."],
        ["Zapatos cerrados", "Tenis de montaña o botas, para más seguridad."],
        ["Mejor pantalón largo", "Jeans o licras, para ir más cómodo."],
        ["Botella de agua", "Trae agua para mantenerte hidratado durante el tour."],
        ["Muda de ropa extra", "Recomendada por la lluvia o el cruce de ríos."],
      ],
    },
    // Fotos mezcladas (las del equipo y las de clientes); en el teléfono
    // se ven todas en el mismo orden.
    // Fotos mezcladas. No se repiten fotos que ya salen en otra parte del
    // sitio (galería, historia del tour, Instagram, About).
    images: [
      { src: "/booking/horse/image7.webp" },
      { src: "/photos/img-9819.webp" },
      // Horizontal: en el teléfono (carrusel vertical) se corta la cara o el búfalo.
      { src: "/tours/bento/buffalo-hug.webp", desktopOnly: true },
      { src: "/booking/horse/image12.webp" },
      { src: "/photos/sloth-dsc9426.webp" },
      { src: "/booking/horse/image8.webp" },
      { src: "/photos/img-0080.webp" },
      { src: "/booking/horse/image13.webp" },
      { src: "/photos/img-9791.webp" },
      { src: "/photos/img-8604.webp" },
      { src: "/photos/img-9979.webp" },
      { src: "/photos/img-0029.webp" },
      { src: "/photos/img-9801.webp" },
    ],
    about: [
      "This horseback riding tour lasts approximately two hours, although the exact duration may vary depending on the pace of the group and the time spent enjoying the ride, taking breaks, and appreciating the surrounding natural beauty.",
      "Before the tour begins, we offer a light snack with fresh fruit or local treats, as well as tastings of natural juices or local liqueurs, depending on availability. During the ride, we make stops to enjoy the scenery, get comfortable with the horses, or relax near the rivers.",
    ],
    routes: [
      "The tour follows several types of trails, ranging from wide gravel paths to narrower forest trails surrounded by nature. We also pass through local farms where you may see wildlife and agricultural areas.",
      "We offer multiple route options depending on weather conditions and our recommendations. Some routes are very relaxed, while others include muddier sections for those looking for a bit of adventure. When conditions allow, there may be opportunities to cross rivers and explore additional trails.",
    ],
    highlights: [
      "Peaceful routes",
      "Lush forest scenery",
      "River crossings (weather permitting)",
    ],
    recommendations: [
      {
        icon: FiSun,
        title: "Sun protection",
        text: "Sunscreen and a hat if you wish.",
      },
      {
        icon: FiShield,
        title: "Insect repellent",
        text: "Especially useful in forested areas.",
      },
      {
        icon: FiCheckCircle,
        title: "Closed-toe shoes",
        text: "Hiking shoes or boots for added safety.",
      },
      {
        icon: PiPants ,
        title: "Long pants recommended",
        text: "Jeans or leggings for better comfort.",
      },
      {
        icon: FiDroplet,
        title: "Water bottle",
        text: "Bring water to stay hydrated during the tour.",
      },
      {
        icon: IoShirtOutline ,
        title: "Extra change of clothes",
        text: "Recommended for rain or river crossings.",
      },
    ],
  },
};

/** El tour con sus textos en el idioma de la página (mismos íconos y fotos). */
export function localizeTour(tour, lang) {
  if (!tour || lang !== "es" || !tour.es) return tour;
  const { es } = tour;
  return {
    ...tour,
    name: es.name ?? tour.name,
    duration: es.duration ?? tour.duration,
    about: es.about ?? tour.about,
    routes: es.routes ?? tour.routes,
    highlights: es.highlights ?? tour.highlights,
    recommendations: es.recommendations
      ? tour.recommendations.map((r, i) => {
          const [title, text] = es.recommendations[i] ?? [r.title, r.text];
          return { ...r, title, text };
        })
      : tour.recommendations,
  };
}
