import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const distPath = path.resolve(root, 'dist')
const ssrPath = path.resolve(distPath, '.ssr')

import { PRERENDERED_PAGES, PRERENDERED_PATHS, SITE_URL, absUrl } from '../src/seo/seoData.js'

// Páginas, títulos y descripciones salen de src/seo/seoData.js (misma fuente
// que el sitio y el sitemap), en inglés y en español.
const escapeHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

function patchMeta(html, seo) {
  let out = html
  seo = Object.fromEntries(Object.entries(seo).map(([k, v]) => [k, escapeHtml(v)]))
  if (seo.image) {
    out = out.replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${seo.image}$2`)
    out = out.replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${seo.image}$2`)
  }
  if (seo.title) {
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${seo.title}</title>`)
    out = out.replace(/(<meta property="og:title" content=")[^"]*(")/,  `$1${seo.title}$2`)
    out = out.replace(/(<meta name="twitter:title" content=")[^"]*(")/,  `$1${seo.title}$2`)
  }
  if (seo.description) {
    out = out.replace(/(<meta name="description" content=")[^"]*(")/,    `$1${seo.description}$2`)
    out = out.replace(/(<meta property="og:description" content=")[^"]*(")/,`$1${seo.description}$2`)
    out = out.replace(/(<meta name="twitter:description" content=")[^"]*(")/,`$1${seo.description}$2`)
  }
  if (seo.canonical) {
    out = out.replace(/(<link rel="canonical" href=")[^"]*(")/,          `$1${seo.canonical}$2`)
  }
  if (seo.ogUrl) {
    out = out.replace(/(<meta property="og:url" content=")[^"]*(")/,     `$1${seo.ogUrl}$2`)
    out = out.replace(/(<meta name="twitter:url" content=")[^"]*(")/,    `$1${seo.ogUrl}$2`)
  }
  return out
}

/** Idioma del documento y enlaces hreflang a la otra versión. */
function patchLang(html, page) {
  const links = !page.alternates.es ? '' : [
    ...Object.entries(page.alternates),
    ['x-default', page.alternates.en],
  ]
    .map(([hl, p]) => `<link rel="alternate" hreflang="${hl}" href="${absUrl(p)}" />`)
    .join('\n    ')
  return html
    .replace(/<html lang="[^"]*">/, `<html lang="${page.lang}">`)
    .replace(/(<meta property="og:locale" content=")[^"]*(")/, `$1${page.lang === 'es' ? 'es_CR' : 'en_US'}$2`)
    .replace(/(<link rel="canonical"[^>]*>)/, `$1\n    ${links}`)
}

// Load SSR entry built by Vite
const { render } = await import(path.join(ssrPath, 'entry-server.js'))

// Base HTML template from client build
const template = (await fs.readFile(path.join(distPath, 'index.html'), 'utf-8')).replace(
  /var prerendered = \[[^\]]*\];/,
  `var prerendered = ${JSON.stringify(PRERENDERED_PATHS)};`,
)

for (const page of PRERENDERED_PAGES) {
  const url = page.path
  process.stdout.write(`Rendering ${url} ...`)

  const appHtml = render(url)

  // Inject rendered HTML and mark as server-rendered for hydration
  let html = template.replace(
    '<div id="root"><!--app-html--></div>',
    `<div id="root" data-server-rendered="true">${appHtml}</div>`
  )

  html = patchMeta(html, {
    title: page.title,
    description: page.description,
    canonical: absUrl(url),
    ogUrl: absUrl(url),
    image: `${SITE_URL}${page.image}`,
  })
  html = patchLang(html, page)

  // dist/index.html para el inicio, dist/es/index.html para "/es/" y
  // dist/<ruta>.html para el resto: así Cloudflare sirve /<ruta> directo
  // (200) sin redirigir, y la URL coincide con el canonical y el sitemap.
  const file = url.endsWith('/')
    ? path.join(distPath, ...url.split('/').filter(Boolean), 'index.html')
    : path.join(distPath, ...url.split('/').filter(Boolean)) + '.html'
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, html)

  console.log(` done → ${path.relative(root, file)}`)
}

// Sitemap generado en cada build (fecha de hoy, solo páginas indexables).
const today = new Date().toISOString().slice(0, 10)
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${PRERENDERED_PAGES.map((p) => `  <url>
    <loc>${absUrl(p.path)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
${Object.entries(p.alternates).map(([hl, a]) => `    <xhtml:link rel="alternate" hreflang="${hl}" href="${absUrl(a)}" />`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${absUrl(p.alternates.en)}" />
    <image:image><image:loc>${SITE_URL}${p.image}</image:loc></image:image>
  </url>`).join('\n')}
</urlset>
`
await fs.writeFile(path.join(distPath, 'sitemap.xml'), sitemap)
console.log(`sitemap.xml → ${PRERENDERED_PAGES.length} URLs`)

// Remove SSR artifacts (not needed in deployment)
await fs.rm(ssrPath, { recursive: true, force: true })

console.log('\nPrerendering complete!')
