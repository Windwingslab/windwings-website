import {
  buildSessionCookie,
  checkRateLimit,
  clearSessionCookie,
  createAdminSession,
  deleteAdminSession,
  requireAdmin,
  updateAdminPassword,
  verifyAdminLogin,
} from './auth'
import { hashClientIp } from './crypto'
import {
  deleteProject,
  getAnalyticsSummary,
  getBrandingSettings,
  getProjectById,
  getServicesSettings,
  listInquiries,
  listProjects,
  reorderProjects,
  saveBrandingSettings,
  saveServicesSettings,
  upsertProject,
} from './db'
import {
  completeMediaUpload,
  deleteMediaObject,
  initMediaUpload,
  maxMediaBytes,
  mediaStorageKind,
  sanitizeMediaKey,
  serveMediaRequest,
  serveStaticVideoWithRange,
  writeMediaChunk,
} from './media'
import { dispatchLeadNotifications } from './notify'
import { buildRobotsTxt, buildSitemapXml, injectDynamicMeta } from './seo'
import {
  sanitizePublicBranding,
  type BrandingSettings,
  type ProjectDto,
  type ProjectImageItem,
  type ServiceItem,
  type WorkerEnv,
} from './types'

const ALLOWED_EVENTS = new Set([
  'page_view',
  'work_open',
  'work_play',
  'contact_open',
  'wechat_copy',
  'pdf_download',
  'inquiry_submit',
  'share_copy',
])

const PROJECT_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('X-Content-Type-Options', 'nosniff')
  return new Response(JSON.stringify(data), { ...init, headers })
}

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('X-Frame-Options', 'SAMEORIGIN')
  return new Response(response.body, { status: response.status, headers })
}

function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || '127.0.0.1'
}

function isSameOriginMutation(request: Request, url: URL): boolean {
  const origin = request.headers.get('Origin')
  if (!origin) return true
  return origin === url.origin
}

function sanitizeAssetPath(raw: string): string {
  const value = raw.trim()
  if (!value) return ''
  if (/^javascript:/i.test(value) || value.includes('..')) {
    throw new Error('资源路径不合法')
  }
  if (/^https?:\/\//i.test(value) || value.startsWith('/media/') || value.startsWith('/works/') || value.startsWith('/assets/')) {
    return value
  }
  return value.replace(/^\/+/, '')
}

function validateProjectPayload(body: Record<string, unknown>, forceId?: string): ProjectDto {
  const id = (forceId ?? String(body.id || '')).trim().toLowerCase()
  if (!id || id.length > 64 || !PROJECT_ID_RE.test(id)) {
    throw new Error('作品 id 只能包含小写字母、数字和单个连字符（如 concert-2026）。')
  }
  const titleZh = String(body.titleZh ?? body.title ?? '').trim()
  const titleEn = String(body.titleEn ?? '').trim()
  const english = String(body.english ?? '').trim()
  const categoryZh = String(body.categoryZh ?? body.category ?? '').trim()
  const categoryEn = String(body.categoryEn ?? '').trim()
  const descriptionZh = String(body.descriptionZh ?? body.description ?? '').trim()
  const descriptionEn = String(body.descriptionEn ?? '').trim()
  const filmUrl = sanitizeAssetPath(String(body.filmUrl ?? body.film ?? ''))
  const status = body.status === 'draft' ? 'draft' : 'published'
  const placeholder = Boolean(body.placeholder)
  const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Math.max(0, Math.floor(Number(body.sortOrder))) : 0

  if (!titleZh) throw new Error('中文标题不能为空。')
  if (!english) throw new Error('英文展示名不能为空。')
  if (!categoryZh) throw new Error('分类不能为空。')
  if (!descriptionZh) throw new Error('中文简介不能为空。')

  const rawImages = Array.isArray(body.images) ? body.images : []
  const images: ProjectImageItem[] = rawImages
    .slice(0, 3)
    .map(item => {
      const rec = (item ?? {}) as Record<string, unknown>
      const src = sanitizeAssetPath(String(rec.src ?? ''))
      const alt = String(rec.alt ?? titleZh).trim() || titleZh
      const altEn = String(rec.alt_en ?? '').trim()
      const position = String(rec.position ?? '').trim()
      const caption = String(rec.caption ?? '').trim()
      const captionEn = String(rec.caption_en ?? '').trim()
      const out: ProjectImageItem = { src, alt }
      if (altEn) out.alt_en = altEn
      if (position) out.position = position
      if (caption) out.caption = caption
      if (captionEn) out.caption_en = captionEn
      return out
    })
    .filter(img => img.src)

  if (images.length === 0) {
    throw new Error('请至少提供一张封面图路径或上传封面图。')
  }

  return {
    id,
    sortOrder,
    status,
    placeholder,
    titleZh,
    titleEn,
    english,
    categoryZh,
    categoryEn,
    descriptionZh,
    descriptionEn,
    filmUrl,
    images,
  }
}

async function verifyTurnstile(secretKey: string, token: string, ip: string): Promise<boolean> {
  if (!token) return false
  const body = new URLSearchParams({ secret: secretKey, response: token, remoteip: ip })
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  })
  if (!res.ok) return false
  const data = (await res.json()) as { success?: boolean }
  return Boolean(data.success)
}

async function handleApiRequest(request: Request, env: WorkerEnv, ctx: ExecutionContext, url: URL): Promise<Response> {
  const path = url.pathname
  const method = request.method

  // Health check
  if (path === '/api/health' && method === 'GET') {
    return json({
      ok: true,
      service: 'windwings-website',
      storage: mediaStorageKind(env),
      maxUploadMb: Math.round(maxMediaBytes(env) / 1024 / 1024),
      timestamp: new Date().toISOString(),
    })
  }

  // Public site payload (projects + sanitized branding + bilingual services)
  if (path === '/api/site' && method === 'GET') {
    const [projects, branding, services] = await Promise.all([
      listProjects(env.DB, false),
      getBrandingSettings(env.DB),
      getServicesSettings(env.DB),
    ])
    return json(
      {
        projects,
        branding: sanitizePublicBranding(branding),
        services,
        turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
      },
      { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' } },
    )
  }

  // Anonymous conversion / engagement analytics event
  if (path === '/api/events' && method === 'POST') {
    const ipHash = await hashClientIp(getClientIp(request))
    const limit = await checkRateLimit(env.DB, `evt:${ipHash}`, 120, 300)
    if (!limit.allowed) return json({ ok: false, error: 'Too many requests' }, { status: 429 })

    let body: Record<string, unknown>
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      return json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
    }

    const eventType = String(body.eventType || '').trim()
    if (!ALLOWED_EVENTS.has(eventType)) {
      return json({ ok: false, error: 'Unsupported eventType' }, { status: 400 })
    }
    const targetId = String(body.targetId || '').trim().slice(0, 80)
    const locale = body.locale === 'en' ? 'en' : 'zh'
    const ua = request.headers.get('User-Agent') || ''
    const isWechat = /MicroMessenger/i.test(ua) ? 1 : 0
    const device = /Mobile|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop'

    ctx.waitUntil(
      env.DB
        .prepare('INSERT INTO analytics_events (event_type, target_id, locale, device, is_wechat) VALUES (?, ?, ?, ?, ?)')
        .bind(eventType, targetId, locale, device, isWechat)
        .run()
        .catch(err =>
          console.error(JSON.stringify({ message: 'analytics insert error', error: err instanceof Error ? err.message : String(err) })),
        ),
    )

    return json({ ok: true }, { status: 202 })
  }

  // Public cooperation inquiry submission
  if (path === '/api/inquiries' && method === 'POST') {
    const ip = getClientIp(request)
    const ipHash = await hashClientIp(ip)
    const limit = await checkRateLimit(env.DB, `inq:${ipHash}`, 5, 600)
    if (!limit.allowed) {
      return json({ ok: false, error: '提交过于频繁，请稍后再试或直接添加微信 windwingslab。' }, { status: 429 })
    }

    let body: Record<string, unknown>
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      return json({ ok: false, error: '请求格式无效' }, { status: 400 })
    }

    // Invisible honeypot field: silently accept spam without storing or notifying
    if (String(body.website || '').trim()) {
      console.log(JSON.stringify({ message: 'honeypot tripped on inquiry', ipHash }))
      return json({ ok: true, id: 'accepted' }, { status: 201 })
    }

    // Optional Turnstile verification when configured
    if (env.TURNSTILE_SECRET_KEY) {
      const turnstileToken = String(body.turnstileToken || '').trim()
      const passed = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, turnstileToken, ip)
      if (!passed) {
        return json({ ok: false, error: '安全校验未通过，请刷新重试。' }, { status: 400 })
      }
    }

    const name = String(body.name || '').trim().slice(0, 80)
    const company = String(body.company || '').trim().slice(0, 120)
    const rawChannel = String(body.contactChannel || 'wechat').trim().toLowerCase()
    const contactChannel = rawChannel === 'email' || rawChannel === 'phone' ? rawChannel : 'wechat'
    const contactValue = String(body.contactValue || '').trim().slice(0, 120)
    const timeline = String(body.timeline || '').trim().slice(0, 120)
    const budget = String(body.budget || '').trim().slice(0, 120)
    const message = String(body.message || '').trim().slice(0, 2000)
    const locale = body.locale === 'en' ? 'en' : 'zh'
    const sourceWorkId = String(body.sourceWorkId || '').trim().slice(0, 80)
    const projectTypes = Array.isArray(body.projectTypes)
      ? body.projectTypes
          .map(v => String(v || '').trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, 8)
      : []

    if (!name) return json({ ok: false, error: '请填写您的称呼。' }, { status: 400 })
    if (!contactValue) return json({ ok: false, error: '请填写微信、邮箱或手机号，方便我们联系您。' }, { status: 400 })
    if (!message || message.length < 4) return json({ ok: false, error: '请简要描述您的项目需求。' }, { status: 400 })

    const id = `inq_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
    await env.DB
      .prepare(
        `INSERT INTO inquiries (
          id, name, company, contact_channel, contact_value,
          project_types_json, timeline, budget, message,
          locale, source_work_id, status, ip_hash, notify_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, 'pending')`,
      )
      .bind(
        id,
        name,
        company,
        contactChannel,
        contactValue,
        JSON.stringify(projectTypes),
        timeline,
        budget,
        message,
        locale,
        sourceWorkId,
        ipHash,
      )
      .run()

    const ua = request.headers.get('User-Agent') || ''
    const isWechat = /MicroMessenger/i.test(ua) ? 1 : 0
    const device = /Mobile|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop'
    const branding = await getBrandingSettings(env.DB)

    ctx.waitUntil(
      Promise.all([
        dispatchLeadNotifications(env, branding, {
          id,
          name,
          company,
          contactChannel,
          contactValue,
          projectTypes,
          timeline,
          budget,
          message,
          locale,
          sourceWorkId,
          origin: url.origin,
        }),
        env.DB
          .prepare("INSERT INTO analytics_events (event_type, target_id, locale, device, is_wechat) VALUES ('inquiry_submit', ?, ?, ?, ?)")
          .bind(sourceWorkId, locale, device, isWechat)
          .run(),
      ]),
    )

    console.log(JSON.stringify({ message: 'inquiry created', id, locale, projectTypesCount: projectTypes.length }))
    return json({ ok: true, id }, { status: 201 })
  }

  // ==================== ADMIN ROUTES ====================
  if (path.startsWith('/api/admin/')) {
    if (method !== 'GET' && !isSameOriginMutation(request, url)) {
      return json({ ok: false, error: 'Cross-origin request rejected' }, { status: 403 })
    }

    // Session status check
    if (path === '/api/admin/session' && method === 'GET') {
      const session = await requireAdmin(request, env)
      const branding = session ? await getBrandingSettings(env.DB) : null
      return json(
        {
          authenticated: Boolean(session),
          username: session?.username || '',
          storage: mediaStorageKind(env),
          maxUploadMb: Math.round(maxMediaBytes(env) / 1024 / 1024),
          hasEmailKey: Boolean(env.RESEND_API_KEY),
          hasWebhook: Boolean(branding?.notifyWebhookUrl || env.NOTIFY_WEBHOOK_URL),
          hasTurnstile: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
        },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    }

    // Login
    if (path === '/api/admin/login' && method === 'POST') {
      const ipHash = await hashClientIp(getClientIp(request))
      const limit = await checkRateLimit(env.DB, `login:${ipHash}`, 10, 900)
      if (!limit.allowed) {
        return json({ ok: false, error: '尝试次数过多，请 15 分钟后再试。' }, { status: 429 })
      }
      let body: Record<string, unknown>
      try {
        body = (await request.json()) as Record<string, unknown>
      } catch {
        return json({ ok: false, error: '请求格式无效' }, { status: 400 })
      }
      const username = String(body.username || '').trim()
      const password = String(body.password || '')
      const ok = await verifyAdminLogin(env, username, password)
      if (!ok) {
        console.log(JSON.stringify({ message: 'admin login failed', username, ipHash }))
        return json({ ok: false, error: '账号或密码不正确。' }, { status: 401 })
      }
      const token = await createAdminSession(env.DB, username)
      console.log(JSON.stringify({ message: 'admin login succeeded', username }))
      return json(
        { ok: true, username },
        {
          status: 200,
          headers: {
            'Set-Cookie': buildSessionCookie(token, request.url),
            'Cache-Control': 'no-store',
          },
        },
      )
    }

    // Logout
    if (path === '/api/admin/logout' && method === 'POST') {
      await deleteAdminSession(env.DB, request)
      return json(
        { ok: true },
        {
          headers: {
            'Set-Cookie': clearSessionCookie(request.url),
            'Cache-Control': 'no-store',
          },
        },
      )
    }

    // All remaining /api/admin/* endpoints require authenticated session
    const admin = await requireAdmin(request, env)
    if (!admin) {
      return json({ ok: false, error: '请先登录风翮后台。' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
    }

    // Change password
    if (path === '/api/admin/password' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
      const currentPassword = String(body.currentPassword || '')
      const newPassword = String(body.newPassword || '')
      if (newPassword.length < 8) {
        return json({ ok: false, error: '新密码至少需要 8 位字符。' }, { status: 400 })
      }
      const ok = await verifyAdminLogin(env, admin.username, currentPassword)
      if (!ok) return json({ ok: false, error: '当前密码验证失败。' }, { status: 400 })
      await updateAdminPassword(env.DB, admin.username, newPassword)
      return json({ ok: true })
    }

    // Admin projects list
    if (path === '/api/admin/projects' && method === 'GET') {
      const projects = await listProjects(env.DB, true)
      return json({ projects }, { headers: { 'Cache-Control': 'no-store' } })
    }

    // Admin create project
    if (path === '/api/admin/projects' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
      const payload = validateProjectPayload(body)
      const existing = await getProjectById(env.DB, payload.id)
      if (existing) {
        return json({ ok: false, error: `作品 id "${payload.id}" 已存在，请换一个新的 id。` }, { status: 409 })
      }
      const saved = await upsertProject(env.DB, payload, true)
      return json({ ok: true, project: saved }, { status: 201 })
    }

    // Admin reorder projects
    if (path === '/api/admin/projects/reorder' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
      const ids = Array.isArray(body.ids) ? body.ids.map(v => String(v || '').trim()).filter(Boolean) : []
      if (!ids.length) return json({ ok: false, error: '缺少排序列表' }, { status: 400 })
      await reorderProjects(env.DB, ids)
      const projects = await listProjects(env.DB, true)
      return json({ ok: true, projects })
    }

    // Admin single project PUT / DELETE
    const projectMatch = path.match(/^\/api\/admin\/projects\/([a-z0-9-]+)$/)
    if (projectMatch) {
      const projectId = projectMatch[1]
      if (method === 'PUT') {
        const existing = await getProjectById(env.DB, projectId)
        if (!existing) return json({ ok: false, error: '未找到该作品。' }, { status: 404 })
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
        const payload = validateProjectPayload({ sortOrder: existing.sortOrder, ...body }, projectId)
        const saved = await upsertProject(env.DB, payload, false)
        return json({ ok: true, project: saved })
      }
      if (method === 'DELETE') {
        const deleted = await deleteProject(env.DB, projectId)
        if (!deleted) return json({ ok: false, error: '未找到该作品。' }, { status: 404 })
        return json({ ok: true })
      }
    }

    // Admin settings GET / PUT
    if (path === '/api/admin/settings' && method === 'GET') {
      const [branding, services] = await Promise.all([
        getBrandingSettings(env.DB),
        getServicesSettings(env.DB),
      ])
      return json({ branding, services }, { headers: { 'Cache-Control': 'no-store' } })
    }

    if (path === '/api/admin/settings' && method === 'PUT') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
      let branding: BrandingSettings | undefined
      let services: ServiceItem[] | undefined
      if (body.branding && typeof body.branding === 'object') {
        const raw = body.branding as Partial<BrandingSettings>
        const sanitized: Partial<BrandingSettings> = {
          ...raw,
          heroPortraitUrl: raw.heroPortraitUrl !== undefined ? sanitizeAssetPath(raw.heroPortraitUrl) : undefined,
          wechatQrUrl: raw.wechatQrUrl !== undefined ? sanitizeAssetPath(raw.wechatQrUrl) : undefined,
          companyPdfUrl: raw.companyPdfUrl !== undefined ? sanitizeAssetPath(raw.companyPdfUrl) : undefined,
          ogImageUrl: raw.ogImageUrl !== undefined ? sanitizeAssetPath(raw.ogImageUrl) : undefined,
        }
        branding = await saveBrandingSettings(env.DB, sanitized)
      }
      if (Array.isArray(body.services) && body.services.length > 0) {
        const cleanServices: ServiceItem[] = body.services.slice(0, 12).map((item, idx) => {
          const rec = item as Record<string, unknown>
          return {
            id: String(rec.id || `service-${idx + 1}`).trim(),
            title: String(rec.title || '').trim(),
            label: String(rec.label || '').trim(),
            descriptionZh: String(rec.descriptionZh || '').trim(),
            descriptionEn: String(rec.descriptionEn || '').trim(),
            tags: String(rec.tags || '').trim(),
          }
        })
        services = await saveServicesSettings(env.DB, cleanServices)
      }
      return json({
        ok: true,
        branding: branding ?? (await getBrandingSettings(env.DB)),
        services: services ?? (await getServicesSettings(env.DB)),
      })
    }

    // Admin inquiries list / patch / delete
    if (path === '/api/admin/inquiries' && method === 'GET') {
      const status = url.searchParams.get('status') || undefined
      const inquiries = await listInquiries(env.DB, status)
      return json({ inquiries }, { headers: { 'Cache-Control': 'no-store' } })
    }

    const inquiryMatch = path.match(/^\/api\/admin\/inquiries\/([a-zA-Z0-9_-]+)$/)
    if (inquiryMatch) {
      const id = inquiryMatch[1]
      if (method === 'PATCH') {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
        const status = body.status
        const notes = typeof body.notes === 'string' ? body.notes.slice(0, 2000) : undefined
        const validStatus = status === 'new' || status === 'contacted' || status === 'archived' ? status : undefined
        if (!validStatus && notes === undefined) {
          return json({ ok: false, error: '没有可更新的字段' }, { status: 400 })
        }
        if (validStatus && notes !== undefined) {
          await env.DB
            .prepare("UPDATE inquiries SET status = ?, notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
            .bind(validStatus, notes, id)
            .run()
        } else if (validStatus) {
          await env.DB
            .prepare("UPDATE inquiries SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
            .bind(validStatus, id)
            .run()
        } else if (notes !== undefined) {
          await env.DB
            .prepare("UPDATE inquiries SET notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
            .bind(notes, id)
            .run()
        }
        return json({ ok: true })
      }
      if (method === 'DELETE') {
        await env.DB.prepare('DELETE FROM inquiries WHERE id = ?').bind(id).run()
        return json({ ok: true })
      }
    }

    // Admin analytics dashboard
    if (path === '/api/admin/analytics' && method === 'GET') {
      const days = Number(url.searchParams.get('days') || '30')
      const summary = await getAnalyticsSummary(env.DB, Number.isFinite(days) ? days : 30)
      return json(summary, { headers: { 'Cache-Control': 'no-store' } })
    }

    // Admin chunked media upload (R2 when bound, D1 chunked fallback otherwise)
    if (path === '/api/admin/media/init' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
      const result = await initMediaUpload(
        env,
        String(body.key || ''),
        Number(body.sizeBytes || 0),
        body.contentType ? String(body.contentType) : undefined,
      )
      return json({ ok: true, ...result })
    }

    if (path === '/api/admin/media/chunk' && method === 'PUT') {
      const key = sanitizeMediaKey(url.searchParams.get('key') || '')
      const index = Number(url.searchParams.get('index') || '-1')
      const contentType = url.searchParams.get('contentType') || ''
      const r2UploadId = url.searchParams.get('r2UploadId') || undefined
      if (!key || !Number.isInteger(index) || index < 0) {
        return json({ ok: false, error: '无效的上传分片参数。' }, { status: 400 })
      }
      const buffer = await request.arrayBuffer()
      const result = await writeMediaChunk(env, key, index, contentType, buffer, r2UploadId)
      return json({ ok: true, ...result })
    }

    if (path === '/api/admin/media/complete' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
      const key = sanitizeMediaKey(String(body.key || ''))
      if (!key) return json({ ok: false, error: '无效的文件路径。' }, { status: 400 })
      const result = await completeMediaUpload(env, {
        key,
        contentType: String(body.contentType || ''),
        sizeBytes: Number(body.sizeBytes || 0),
        chunkSize: Number(body.chunkSize || 0),
        chunkCount: Number(body.chunkCount || 0),
        r2UploadId: body.r2UploadId ? String(body.r2UploadId) : undefined,
        parts: Array.isArray(body.parts)
          ? (body.parts as Array<{ partNumber: number; etag: string }>)
          : undefined,
      })
      return json({ ok: true, ...result })
    }

    if (path === '/api/admin/media' && method === 'DELETE') {
      const key = url.searchParams.get('key') || ''
      await deleteMediaObject(env, key)
      return json({ ok: true })
    }

    return json({ ok: false, error: 'Admin endpoint not found' }, { status: 404 })
  }

  return json({ ok: false, error: 'API endpoint not found' }, { status: 404 })
}

export default {
  async fetch(request: Request, rawEnv: Env, ctx: ExecutionContext): Promise<Response> {
    const env = rawEnv as WorkerEnv
    const url = new URL(request.url)

    try {
      // 1. Dynamic SEO endpoints
      if (url.pathname === '/robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
        return buildRobotsTxt(url.origin)
      }
      if (url.pathname === '/sitemap.xml' && (request.method === 'GET' || request.method === 'HEAD')) {
        const projects = await listProjects(env.DB, false)
        return buildSitemapXml(url.origin, projects)
      }

      // 2. Dynamic uploaded media streaming (/media/<key>) and static MP4 Range streaming
      if (url.pathname.startsWith('/media/') && (request.method === 'GET' || request.method === 'HEAD')) {
        const key = decodeURIComponent(url.pathname.slice('/media/'.length))
        return serveMediaRequest(request, env, key)
      }
      if (url.pathname.startsWith('/works/') && url.pathname.endsWith('.mp4') && (request.method === 'GET' || request.method === 'HEAD')) {
        return serveStaticVideoWithRange(request, env)
      }

      // 3. API routes (/api/*)
      if (url.pathname.startsWith('/api/')) {
        return await handleApiRequest(request, env, ctx, url)
      }

      // 4. Home HTML with dynamic Open Graph / WeChat sharing metadata + JSON-LD
      if ((url.pathname === '/' || url.pathname === '/index.html') && (request.method === 'GET' || request.method === 'HEAD')) {
        const assetRes = await env.ASSETS.fetch(request)
        if (!assetRes.ok) return assetRes
        const [branding, projects] = await Promise.all([
          getBrandingSettings(env.DB).catch(() => null),
          listProjects(env.DB, false).catch(() => []),
        ])
        if (!branding) return withSecurityHeaders(assetRes)
        return withSecurityHeaders(injectDynamicMeta(assetRes, url, branding, projects))
      }

      // 5. Fallback to Workers Static Assets (includes /admin/, /404.html, /works/*, /assets/*)
      return withSecurityHeaders(await env.ASSETS.fetch(request))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal server error'
      console.error(
        JSON.stringify({
          message: 'worker request failed',
          method: request.method,
          path: url.pathname,
          error: message,
        }),
      )
      if (url.pathname.startsWith('/api/')) {
        const status = /不能|无效|不支持|超出|已存在|格式|请|不合法/.test(message) ? 400 : 500
        return json({ ok: false, error: status === 400 ? message : '服务器处理失败，请稍后重试。' }, { status })
      }
      return new Response('Internal Server Error', { status: 500 })
    }
  },
} satisfies ExportedHandler<Env>
