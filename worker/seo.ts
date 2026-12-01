import type { BrandingSettings, ProjectDto } from './types'

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function htmlAttrEscape(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function toAbsoluteUrl(origin: string, maybeRelative: string): string {
  if (!maybeRelative) return `${origin}/works/en-opening/cover.jpg`
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative
  return `${origin}/${maybeRelative.replace(/^\/+/, '')}`
}

export function buildRobotsTxt(origin: string): Response {
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n')
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}

export function buildSitemapXml(origin: string, projects: ProjectDto[]): Response {
  const today = new Date().toISOString().slice(0, 10)
  const urls: Array<{ loc: string; lastmod: string; priority: string }> = [
    { loc: `${origin}/`, lastmod: today, priority: '1.0' },
    { loc: `${origin}/?lang=zh`, lastmod: today, priority: '0.9' },
    { loc: `${origin}/?lang=en`, lastmod: today, priority: '0.9' },
  ]
  for (const project of projects) {
    if (project.status !== 'published') continue
    urls.push({
      loc: `${origin}/?work=${encodeURIComponent(project.id)}`,
      lastmod: (project.updatedAt || today).slice(0, 10),
      priority: '0.8',
    })
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(
      u =>
        `  <url><loc>${xmlEscape(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.priority}</priority></url>`,
    ),
    '</urlset>',
  ].join('\n')

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}

export function injectDynamicMeta(
  response: Response,
  url: URL,
  branding: BrandingSettings,
  projects: ProjectDto[],
): Response {
  const langParam = url.searchParams.get('lang')
  const isEn = langParam === 'en'
  const workId = url.searchParams.get('work') || ''
  const activeWork = workId ? projects.find(p => p.id === workId && p.status === 'published') : undefined

  const siteTitle = isEn ? 'windwings — 风翮 | Independent Visual Studio' : '风翮 — windwings | 独立视觉工作室'
  const title = activeWork
    ? isEn
      ? `${activeWork.titleEn || activeWork.titleZh} — windwings`
      : `${activeWork.titleZh} — 风翮 / windwings`
    : siteTitle

  const description = activeWork
    ? isEn
      ? activeWork.descriptionEn || activeWork.descriptionZh
      : activeWork.descriptionZh
    : isEn
      ? 'windwings is an independent visual studio crafting live concert visuals, stage VJ, opening films, and brand motion.'
      : '风翮 / windwings — 专注演唱会现场视觉、舞台 VJ、开场影像与品牌创意。从舞台到影像，让创意成为难忘的现场。'

  const ogImage = toAbsoluteUrl(
    url.origin,
    activeWork?.images?.[0]?.src || branding.ogImageUrl || 'works/en-opening/cover.jpg',
  )
  const canonicalUrl = activeWork
    ? `${url.origin}/?work=${encodeURIComponent(activeWork.id)}`
    : `${url.origin}/`

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'windwings / 风翮',
    legalName: branding.companyLegalZh.split('·')[0].trim() || '北京风翮文化传媒有限公司',
    url: url.origin,
    email: branding.email,
    description: '专注演唱会现场视觉、舞台 VJ、开场影像与品牌视觉创意的独立视觉工作室。',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Beijing',
      addressCountry: 'CN',
    },
  }).replace(/</g, '\\u003c')

  const headTags = [
    `<link rel="canonical" href="${htmlAttrEscape(canonicalUrl)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="风翮 / windwings" />`,
    `<meta property="og:title" content="${htmlAttrEscape(title)}" />`,
    `<meta property="og:description" content="${htmlAttrEscape(description)}" />`,
    `<meta property="og:url" content="${htmlAttrEscape(canonicalUrl)}" />`,
    `<meta property="og:image" content="${htmlAttrEscape(ogImage)}" />`,
    `<meta property="og:locale" content="${isEn ? 'en_US' : 'zh_CN'}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${htmlAttrEscape(title)}" />`,
    `<meta name="twitter:description" content="${htmlAttrEscape(description)}" />`,
    `<meta name="twitter:image" content="${htmlAttrEscape(ogImage)}" />`,
    `<script type="application/ld+json">${jsonLd}</script>`,
  ].join('\n    ')

  const rewritten = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(title)
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', description)
      },
    })
    .on('head', {
      element(el) {
        el.append(`\n    ${headTags}\n  `, { html: true })
      },
    })
    .transform(response)

  const headers = new Headers(rewritten.headers)
  headers.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  return new Response(rewritten.body, { status: rewritten.status, headers })
}
