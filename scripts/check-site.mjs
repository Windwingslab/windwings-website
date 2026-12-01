import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const isCloudflareDist = existsSync('dist/client/index.html')
const distRoot = isCloudflareDist ? 'dist/client' : 'dist'
const base = isCloudflareDist ? '/' : '/windwings-website/'

const html = readFileSync(join(distRoot, 'index.html'), 'utf8')
assert.match(html, /<title>windwings — 风翮<\/title>/)
assert.match(html, /theme-color" content="#171819"/)
assert(!html.includes('fonts.cdnfonts.com'), 'Production HTML must self-host Geist fonts (no external cdnfonts)')
assert(!html.includes('/src/main.tsx'), 'Production HTML must load compiled JS')

assert(existsSync(join(distRoot, 'admin/index.html')), 'Admin page missing from dist')
const adminHtml = readFileSync(join(distRoot, 'admin/index.html'), 'utf8')
assert(!adminHtml.includes('/src/admin/main.tsx'), 'Admin HTML must load compiled JS')
assert(!adminHtml.includes('fonts.cdnfonts.com'), 'Admin HTML must self-host Geist fonts')

assert(existsSync(join(distRoot, '404.html')), '404 page missing from dist')

const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1])
for (const url of urls.filter(u => u.startsWith('/'))) {
  assert(url.startsWith(base), `Incorrect project base: ${url}`)
  assert(existsSync(join(distRoot, url.slice(base.length))), `Missing HTML asset: ${url}`)
}

const assetsDir = join(distRoot, 'assets')
const jsFiles = readdirSync(assetsDir).filter(file => file.endsWith('.js'))
const cssFiles = readdirSync(assetsDir).filter(file => file.endsWith('.css'))
const woffFiles = readdirSync(assetsDir).filter(file => file.endsWith('.woff2'))
assert(woffFiles.length >= 2, 'Self-hosted Geist woff2 font files must be bundled in assets/')

const bundle = jsFiles.map(file => readFileSync(join(assetsDir, file), 'utf8')).join('\n')
const cssBundle = cssFiles.map(file => readFileSync(join(assetsDir, file), 'utf8')).join('\n')
assert(!/\bjack\b/i.test(bundle), 'Reference branding leaked into the production bundle')
assert(!bundle.includes('风人院'), 'Personal product brand 风人院 must never leak into company website bundle')
assert(cssBundle.includes('Geist Variable'), 'Self-hosted Geist Variable font-face missing in CSS bundle')
assert(bundle.includes('Jp404685320@gmail.com'))
assert(bundle.includes('windwingslab'))
assert(bundle.includes('xuliang-special-appearance'))
assert(bundle.includes('en-opening'))
assert(bundle.includes('xuliang-concert'))

const projects = JSON.parse(readFileSync('content/projects.json', 'utf8')).projects
assert(Array.isArray(projects) && projects.length > 0, 'Projects must be a non-empty list')
assert.equal(new Set(projects.map(project => project.id)).size, projects.length, 'Project ids must be unique')
for (const project of projects) {
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.id), `Invalid project id: ${project.id}`)
  for (const key of ['title', 'english', 'category', 'description']) {
    assert(typeof project[key] === 'string' && project[key].trim(), `Missing ${key}: ${project.id}`)
  }
  assert(Array.isArray(project.images) && project.images.length > 0, `Missing images: ${project.id}`)
  for (const image of project.images || []) {
    if (!image.src || /^https?:/i.test(image.src)) continue
    assert(existsSync(join('public', image.src)), `Missing project image: ${image.src}`)
    assert(existsSync(join(distRoot, image.src)), `Missing built project image: ${image.src}`)
  }
  if (project.film && !/^https?:/i.test(project.film)) {
    assert(existsSync(join('public', project.film)), `Missing project film: ${project.film}`)
    assert(existsSync(join(distRoot, project.film)), `Missing built project film: ${project.film}`)
  }
}

const references = JSON.parse(readFileSync('src/reference-assets.json', 'utf8'))
assert.equal(references.filter(asset => asset.url.endsWith('.gif')).length, 21)
assert.equal(references.filter(asset => asset.url.endsWith('.png')).length, 5)
for (const asset of references.filter(asset => asset.local)) {
  assert(existsSync(join(distRoot, asset.file)), `Missing reference asset: ${asset.file}`)
}
const protectedFiles = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(
    file =>
      file.startsWith('作品素材/') ||
      (/\.(md|csv|json)$/.test(file) &&
        !file.startsWith('docs/') &&
        file !== 'README.md' &&
        !file.includes('package') &&
        file !== 'content/projects.json'),
  )
for (const file of protectedFiles) assert(existsSync(file), `Original file removed: ${file}`)
assert(existsSync('archive/index.legacy.html'))
assert(existsSync('ADMIN.md'))
assert(existsSync('wrangler.jsonc'))
console.log(
  `PASS: ${isCloudflareDist ? 'Cloudflare Workers' : 'GitHub Pages'} dist (${base}), self-hosted Geist (${woffFiles.length} woff2), admin + 404 pages, ${projects.length} projects verified, zero brand leaks.`,
)
