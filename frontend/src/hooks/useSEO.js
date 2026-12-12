import { useEffect } from "react";
import { PAGES, PAGES_ES, SITE_URL, absUrl, NIGHT_WALK_LIVE } from "../seo/seoData";
import { useLang } from "../i18n/lang";

/**
 * Hook to handle dynamic SEO per page
 * Updates title, meta description, canonical URL and Open Graph tags
 *
 * @param {Object} options - SEO configuration
 * @param {string} options.title - Page title
 * @param {string} options.description - SEO description
 * @param {string} options.keywords - Keywords separated by comma
 * @param {string} options.canonical - Canonical URL of the page
 * @param {string} options.image - Image for Open Graph
 * @param {string} options.type - Page type (website, article, product)
 */
export function useSEO({
  title = "Nature Tours La Fortuna",
  description = "Experience the best horseback riding tours in La Fortuna, Costa Rica through lush rainforest and beautiful nature trails.",
  keywords = "horseback riding la fortuna, horse tours costa rica, arenal volcano tours",
  canonical = "https://naturetourslafortuna.com/",
  image = "https://naturetourslafortuna.com/og-image.webp",
  type = "website",
  robots = "index, follow",
  lang = "en",
  alternates = null, // { en: "/about", es: "/es/nosotros" }
}) {
  useEffect(() => {
    // Actualizar título
    document.title = title;

    // Helper para actualizar o crear meta tags
    const updateMeta = (selector, attribute, content) => {
      let element = document.querySelector(selector);
      if (element) {
        element.setAttribute("content", content);
      } else {
        element = document.createElement("meta");
        const [attr, value] = Object.entries(
          selector.includes("property=")
            ? { property: selector.match(/property="([^"]+)"/)[1] }
            : { name: selector.match(/name="([^"]+)"/)[1] }
        )[0];
        element.setAttribute(attr, value);
        element.setAttribute("content", content);
        document.head.appendChild(element);
      }
    };

    // Meta tags básicos
    updateMeta('meta[name="description"]', "content", description);
    updateMeta('meta[name="keywords"]', "content", keywords);
    updateMeta('meta[name="robots"]', "content", robots);
    updateMeta('meta[name="googlebot"]', "content", robots);

    // Open Graph
    updateMeta('meta[property="og:title"]', "content", title);
    updateMeta('meta[property="og:description"]', "content", description);
    updateMeta('meta[property="og:url"]', "content", canonical);
    updateMeta('meta[property="og:image"]', "content", image);
    updateMeta('meta[property="og:type"]', "content", type);

    // Twitter
    updateMeta('meta[name="twitter:title"]', "content", title);
    updateMeta('meta[name="twitter:description"]', "content", description);
    updateMeta('meta[name="twitter:url"]', "content", canonical);
    updateMeta('meta[name="twitter:image"]', "content", image);

    // Canonical URL
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (canonicalLink) {
      canonicalLink.setAttribute("href", canonical);
    } else {
      canonicalLink = document.createElement("link");
      canonicalLink.setAttribute("rel", "canonical");
      canonicalLink.setAttribute("href", canonical);
      document.head.appendChild(canonicalLink);
    }
    // Idioma de la página y sus versiones en otros idiomas (hreflang).
    document.documentElement.lang = lang;
    updateMeta('meta[property="og:locale"]', "content", lang === "es" ? "es_CR" : "en_US");
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
    if (alternates?.es) {
      for (const [hl, path] of [...Object.entries(alternates), ["x-default", alternates.en]]) {
        const link = document.createElement("link");
        link.rel = "alternate";
        link.hreflang = hl;
        link.href = absUrl(path);
        document.head.appendChild(link);
      }
    }
  }, [title, description, keywords, canonical, image, type, robots, lang, alternatesKey(alternates)]);
}

const alternatesKey = (a) => (a ? `${a.en}|${a.es}` : "");

/**
 * SEO de una página pública en el idioma de la URL: usePageSEO("about").
 * Pone título, descripción, canonical, idioma y los hreflang de las dos
 * versiones.
 */
export function usePageSEO(key) {
  const lang = useLang();
  const page = (lang === "es" ? PAGES_ES : PAGES)[key];
  const noindex = key === "nightWalk" && !NIGHT_WALK_LIVE;
  useSEO({
    ...fromPage(page),
    lang,
    alternates: noindex || key === "nightWalk" ? null : { en: PAGES[key].path, es: PAGES_ES[key].path },
    robots: noindex ? "noindex, follow" : "index, follow",
  });
}

// SEO por página: sale de src/seo/seoData.js (misma fuente que el prerender
// y el sitemap).
function fromPage(page) {
  return {
    title: page.title,
    description: page.description,
    canonical: absUrl(page.path),
    image: `${SITE_URL}${page.image}`,
  };
}

export const SEO_CONFIG = {
  home: fromPage(PAGES.home),
  horseback: fromPage(PAGES.horseback),
  tours: fromPage(PAGES.tours),
  nightWalk: { ...fromPage(PAGES.nightWalk), robots: NIGHT_WALK_LIVE ? "index, follow" : "noindex, follow" },
  about: fromPage(PAGES.about),
  services: fromPage(PAGES.services),
  contact: fromPage(PAGES.contact),
  // Páginas de reserva: no se indexan (son pasos del pago, no contenido).
  checkout: {
    title: "Book Your Tour | Nature Tours La Fortuna",
    description: "Select your date and group size to book your tour in La Fortuna.",
    canonical: `${SITE_URL}/checkout`,
    robots: "noindex, follow",
  },
};

export default useSEO;
