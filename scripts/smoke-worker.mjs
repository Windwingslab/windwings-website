#!/usr/bin/env node
/**
 * End-to-end verification script for Windwings Cloudflare Worker + D1 + Media streaming.
 * Usage: BASE_URL=http://127.0.0.1:4173 ADMIN_PASS=... node scripts/smoke-worker.mjs
 */
import assert from 'node:assert/strict'

const baseUrl = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '')
const adminUser = process.env.ADMIN_USER || 'windwings'
const adminPass = process.env.ADMIN_PASS || ''

async function req(path, init = {}) {
  const res = await fetch(`${baseUrl}${path}`, init)
  return res
}

async function main() {
  console.log(`Smoke-testing Windwings Worker at ${baseUrl} ...`)

  // 1. Health check
  const healthRes = await req('/api/health')
  assert.equal(healthRes.status, 200)
  const health = await healthRes.json()
  assert.equal(health.ok, true)
  assert.equal(health.service, 'windwings-website')

  // 2. Public site data (projects + sanitized branding + bilingual services)
  const siteRes = await req('/api/site')
  assert.equal(siteRes.status, 200)
  const site = await siteRes.json()
  assert(Array.isArray(site.projects) && site.projects.length >= 2)
  assert.equal(site.branding.email, 'Jp404685320@gmail.com')
  assert.equal(site.branding.wechatId, 'windwingslab')
  assert.equal(site.branding.notifyWebhookUrl, undefined, 'Webhook URL must never leak to public /api/site')
  assert(Array.isArray(site.services) && site.services.length === 5)
  assert(site.services[0].descriptionEn.length > 10, 'Services must include English description')

  // 3. Dynamic OG meta + JSON-LD + single work deep-link OG
  const homeRes = await req('/?work=en-opening&lang=zh')
  assert.equal(homeRes.status, 200)
  const homeHtml = await homeRes.text()
  assert(homeHtml.includes('og:title'), 'Missing dynamic og:title')
  assert(homeHtml.includes('EN 开场影像'), 'Missing active work title in dynamic OG meta')
  assert(homeHtml.includes('application/ld+json'), 'Missing Organization JSON-LD')
  assert(!homeHtml.includes('cdnfonts.com'), 'Must not reference external cdnfonts')

  // 4. robots.txt + sitemap.xml + custom 404
  const robots = await (await req('/robots.txt')).text()
  assert(robots.includes('Disallow: /admin'))
  assert(robots.includes('Sitemap:'))

  const sitemap = await (await req('/sitemap.xml')).text()
  assert(sitemap.includes('?work=en-opening'))

  const notFoundRes = await req('/definitely-missing-page-xyz')
  assert.equal(notFoundRes.status, 404)
  const notFoundHtml = await notFoundRes.text()
  assert(notFoundHtml.includes('风翮'))

  // 5. Analytics event ingestion
  const evtRes = await req('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType: 'page_view', locale: 'zh' }),
  })
  assert.equal(evtRes.status, 202)

  // 6. Inquiry submission + honeypot rejection
  const honeyRes = await req('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Bot',
      contactChannel: 'wechat',
      contactValue: 'bot123',
      message: 'spam test',
      website: 'https://spam.example.com',
    }),
  })
  assert.equal(honeyRes.status, 201)
  const honeyJson = await honeyRes.json()
  assert.equal(honeyJson.id, 'accepted')

  const inqRes = await req('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: '测试甲方',
      company: '测试演艺公司',
      contactChannel: 'wechat',
      contactValue: 'smoke-test-wx',
      projectTypes: ['现场视觉', '舞台 VJ'],
      timeline: '2026 Q3',
      message: '这是一条自动化集成测试询单，测试完立即删除。',
      locale: 'zh',
      sourceWorkId: 'en-opening',
    }),
  })
  assert.equal(inqRes.status, 201)
  const inqData = await inqRes.json()
  assert(inqData.id && inqData.id.startsWith('inq_'))

  // 7. Admin protected routes reject unauthenticated access
  const unauthRes = await req('/api/admin/projects')
  assert.equal(unauthRes.status, 401)

  if (!adminPass) {
    console.log('PASS (public checks; set ADMIN_PASS to run authenticated admin + media checks)')
    return
  }

  // 8. Admin login
  const loginRes = await req('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: adminUser, password: adminPass }),
  })
  assert.equal(loginRes.status, 200)
  const cookie = loginRes.headers.get('set-cookie')?.split(';')[0]
  assert(cookie && cookie.startsWith('windwings_admin_session='))
  const authHeaders = { Cookie: cookie, 'Content-Type': 'application/json' }

  // 9. Verify inquiry appears & clean it up
  const inqList = await (await req('/api/admin/inquiries', { headers: { Cookie: cookie } })).json()
  assert(inqList.inquiries.some(i => i.id === inqData.id), 'Submitted inquiry missing from admin list')
  assert.equal(
    (await req(`/api/admin/inquiries/${inqData.id}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'contacted', notes: 'smoke verified' }),
    })).status,
    200,
  )
  assert.equal((await req(`/api/admin/inquiries/${inqData.id}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 200)

  // 10. Verify chunked media upload (minimal valid JPEG) + HTTP Range 206 streaming + cleanup
  const tinyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9])
  const mediaKey = `site/smoke-${Date.now()}.jpg`
  const initJson = await (
    await req('/api/admin/media/init', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ key: mediaKey, sizeBytes: tinyJpeg.byteLength, contentType: 'image/jpeg' }),
    })
  ).json()
  assert.equal(initJson.ok, true)

  const chunkRes = await req(`/api/admin/media/chunk?key=${encodeURIComponent(initJson.key)}&index=0&contentType=image/jpeg`, {
    method: 'PUT',
    headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' },
    body: tinyJpeg,
  })
  assert.equal(chunkRes.status, 200)

  const completeJson = await (
    await req('/api/admin/media/complete', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        key: initJson.key,
        contentType: 'image/jpeg',
        sizeBytes: tinyJpeg.byteLength,
        chunkSize: initJson.chunkSize,
        chunkCount: 1,
      }),
    })
  ).json()
  assert.equal(completeJson.ok, true)

  // Range streaming test (206 Partial Content)
  const rangeRes = await req(completeJson.url, { headers: { Range: 'bytes=0-3' } })
  assert.equal(rangeRes.status, 206)
  assert.equal(rangeRes.headers.get('content-range'), `bytes 0-3/${tinyJpeg.byteLength}`)
  const rangeBuf = new Uint8Array(await rangeRes.arrayBuffer())
  assert.deepEqual([...rangeBuf], [0xff, 0xd8, 0xff, 0xe0])

  // Clean up test media
  assert.equal((await req(`/api/admin/media?key=${encodeURIComponent(initJson.key)}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 200)

  // 11. Admin analytics endpoint
  const anaJson = await (await req('/api/admin/analytics?days=30', { headers: { Cookie: cookie } })).json()
  assert(anaJson.totals.pageViews >= 1)

  // 12. Logout invalidates session
  assert.equal((await req('/api/admin/logout', { method: 'POST', headers: { Cookie: cookie } })).status, 200)
  assert.equal((await req('/api/admin/projects', { headers: { Cookie: cookie } })).status, 401)

  console.log('PASS: Full E2E Worker + D1 + Dynamic OG + Inquiries + Admin Auth + Chunked Media Range 206 verified!')
}

main().catch(err => {
  console.error('SMOKE TEST FAILED:', err)
  process.exit(1)
})
