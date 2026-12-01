import {
  DEFAULT_BRANDING,
  DEFAULT_SERVICES,
  type BrandingSettings,
  type InquiryRecord,
  type ProjectDto,
  type ProjectImageItem,
  type ServiceItem,
} from './types'

interface ProjectRow {
  id: string
  sort_order: number
  status: 'published' | 'draft'
  placeholder: number
  title_zh: string
  title_en: string
  english: string
  category_zh: string
  category_en: string
  description_zh: string
  description_en: string
  film_url: string
  images_json: string
  created_at: string
  updated_at: string
}

interface InquiryRow {
  id: string
  name: string
  company: string
  contact_channel: 'wechat' | 'email' | 'phone'
  contact_value: string
  project_types_json: string
  timeline: string
  budget: string
  message: string
  locale: 'zh' | 'en'
  source_work_id: string
  status: 'new' | 'contacted' | 'archived'
  notes: string
  notify_status: string
  created_at: string
  updated_at: string
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function mapProjectRow(row: ProjectRow): ProjectDto {
  const images = safeParseJson<ProjectImageItem[]>(row.images_json, [])
  return {
    id: row.id,
    sortOrder: row.sort_order,
    status: row.status === 'draft' ? 'draft' : 'published',
    placeholder: Boolean(row.placeholder),
    titleZh: row.title_zh,
    titleEn: row.title_en || '',
    english: row.english || '',
    categoryZh: row.category_zh,
    categoryEn: row.category_en || '',
    descriptionZh: row.description_zh,
    descriptionEn: row.description_en || '',
    filmUrl: row.film_url || '',
    images: Array.isArray(images) ? images : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapInquiryRow(row: InquiryRow): InquiryRecord {
  const projectTypes = safeParseJson<string[]>(row.project_types_json, [])
  return {
    id: row.id,
    name: row.name,
    company: row.company,
    contactChannel: row.contact_channel,
    contactValue: row.contact_value,
    projectTypes: Array.isArray(projectTypes) ? projectTypes : [],
    timeline: row.timeline,
    budget: row.budget,
    message: row.message,
    locale: row.locale === 'en' ? 'en' : 'zh',
    sourceWorkId: row.source_work_id,
    status: row.status,
    notes: row.notes,
    notifyStatus: row.notify_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function listProjects(db: D1Database, includeDrafts = false): Promise<ProjectDto[]> {
  const sql = includeDrafts
    ? 'SELECT * FROM projects ORDER BY sort_order ASC, created_at ASC'
    : "SELECT * FROM projects WHERE status = 'published' ORDER BY sort_order ASC, created_at ASC"
  const result = await db.prepare(sql).all<ProjectRow>()
  return (result.results ?? []).map(mapProjectRow)
}

export async function getProjectById(db: D1Database, id: string): Promise<ProjectDto | null> {
  const row = await db.prepare('SELECT * FROM projects WHERE id = ?').bind(id).first<ProjectRow>()
  return row ? mapProjectRow(row) : null
}

export async function upsertProject(db: D1Database, project: ProjectDto, isCreate: boolean): Promise<ProjectDto> {
  const imagesJson = JSON.stringify(project.images)
  if (isCreate) {
    const maxRow = await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM projects').first<{ max_sort: number }>()
    const sortOrder = project.sortOrder > 0 ? project.sortOrder : (maxRow?.max_sort ?? 0) + 1
    await db
      .prepare(
        `INSERT INTO projects (
          id, sort_order, status, placeholder,
          title_zh, title_en, english,
          category_zh, category_en,
          description_zh, description_en,
          film_url, images_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        project.id,
        sortOrder,
        project.status,
        project.placeholder ? 1 : 0,
        project.titleZh,
        project.titleEn,
        project.english,
        project.categoryZh,
        project.categoryEn,
        project.descriptionZh,
        project.descriptionEn,
        project.filmUrl,
        imagesJson,
      )
      .run()
  } else {
    await db
      .prepare(
        `UPDATE projects SET
          sort_order = ?, status = ?, placeholder = ?,
          title_zh = ?, title_en = ?, english = ?,
          category_zh = ?, category_en = ?,
          description_zh = ?, description_en = ?,
          film_url = ?, images_json = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?`,
      )
      .bind(
        project.sortOrder,
        project.status,
        project.placeholder ? 1 : 0,
        project.titleZh,
        project.titleEn,
        project.english,
        project.categoryZh,
        project.categoryEn,
        project.descriptionZh,
        project.descriptionEn,
        project.filmUrl,
        imagesJson,
        project.id,
      )
      .run()
  }

  const saved = await getProjectById(db, project.id)
  if (!saved) throw new Error('保存作品后读取失败')
  return saved
}

export async function deleteProject(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM projects WHERE id = ?').bind(id).run()
  return (result.meta.changes ?? 0) > 0
}

export async function reorderProjects(db: D1Database, orderedIds: string[]): Promise<void> {
  if (!orderedIds.length) return
  const statements = orderedIds.map((id, idx) =>
    db
      .prepare("UPDATE projects SET sort_order = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
      .bind(idx + 1, id),
  )
  await db.batch(statements)
}

export async function getBrandingSettings(db: D1Database): Promise<BrandingSettings> {
  const row = await db
    .prepare("SELECT value_json FROM site_settings WHERE key = 'branding'")
    .first<{ value_json: string }>()
  const stored = safeParseJson<Partial<BrandingSettings>>(row?.value_json, {})
  return { ...DEFAULT_BRANDING, ...stored }
}

export async function saveBrandingSettings(db: D1Database, next: Partial<BrandingSettings>): Promise<BrandingSettings> {
  const current = await getBrandingSettings(db)
  const merged: BrandingSettings = {
    ...current,
    ...next,
    marqueeMode: next.marqueeMode && ['reference', 'works', 'hidden'].includes(next.marqueeMode) ? next.marqueeMode : current.marqueeMode,
  }
  await db
    .prepare(
      "INSERT INTO site_settings (key, value_json, updated_at) VALUES ('branding', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
    )
    .bind(JSON.stringify(merged))
    .run()
  return merged
}

export async function getServicesSettings(db: D1Database): Promise<ServiceItem[]> {
  const row = await db
    .prepare("SELECT value_json FROM site_settings WHERE key = 'services'")
    .first<{ value_json: string }>()
  const stored = safeParseJson<ServiceItem[]>(row?.value_json, [])
  return Array.isArray(stored) && stored.length > 0 ? stored : DEFAULT_SERVICES
}

export async function saveServicesSettings(db: D1Database, services: ServiceItem[]): Promise<ServiceItem[]> {
  await db
    .prepare(
      "INSERT INTO site_settings (key, value_json, updated_at) VALUES ('services', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
    )
    .bind(JSON.stringify(services))
    .run()
  return services
}

export async function listInquiries(db: D1Database, status?: string): Promise<InquiryRecord[]> {
  const validStatus = status && ['new', 'contacted', 'archived'].includes(status) ? status : null
  const result = validStatus
    ? await db.prepare('SELECT * FROM inquiries WHERE status = ? ORDER BY created_at DESC LIMIT 200').bind(validStatus).all<InquiryRow>()
    : await db.prepare('SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 200').all<InquiryRow>()
  return (result.results ?? []).map(mapInquiryRow)
}

export async function getAnalyticsSummary(db: D1Database, days = 30) {
  const safeDays = Math.min(90, Math.max(1, Math.floor(days)))
  const cutoff = new Date(Date.now() - safeDays * 86400 * 1000).toISOString()

  const [countsRes, worksRes, dailyRes, localeRes, leadsRes] = await Promise.all([
    db
      .prepare('SELECT event_type, COUNT(*) AS cnt FROM analytics_events WHERE created_at >= ? GROUP BY event_type')
      .bind(cutoff)
      .all<{ event_type: string; cnt: number }>(),
    db
      .prepare(
        "SELECT target_id, event_type, COUNT(*) AS cnt FROM analytics_events WHERE created_at >= ? AND event_type IN ('work_open', 'work_play', 'share_copy') AND target_id != '' GROUP BY target_id, event_type ORDER BY cnt DESC",
      )
      .bind(cutoff)
      .all<{ target_id: string; event_type: string; cnt: number }>(),
    db
      .prepare(
        "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS views FROM analytics_events WHERE created_at >= ? AND event_type = 'page_view' GROUP BY day ORDER BY day ASC",
      )
      .bind(cutoff)
      .all<{ day: string; views: number }>(),
    db
      .prepare(
        "SELECT locale, SUM(CASE WHEN is_wechat = 1 THEN 1 ELSE 0 END) AS wechat_views, COUNT(*) AS views FROM analytics_events WHERE created_at >= ? AND event_type = 'page_view' GROUP BY locale",
      )
      .bind(cutoff)
      .all<{ locale: string; wechat_views: number; views: number }>(),
    db
      .prepare('SELECT status, COUNT(*) AS cnt FROM inquiries GROUP BY status')
      .all<{ status: string; cnt: number }>(),
  ])

  const counts: Record<string, number> = {}
  for (const row of countsRes.results ?? []) counts[row.event_type] = row.cnt

  const workStatsMap = new Map<string, { id: string; opens: number; plays: number; shares: number }>()
  for (const row of worksRes.results ?? []) {
    const entry = workStatsMap.get(row.target_id) ?? { id: row.target_id, opens: 0, plays: 0, shares: 0 }
    if (row.event_type === 'work_open') entry.opens = row.cnt
    if (row.event_type === 'work_play') entry.plays = row.cnt
    if (row.event_type === 'share_copy') entry.shares = row.cnt
    workStatsMap.set(row.target_id, entry)
  }

  const inquiryCounts: Record<string, number> = { new: 0, contacted: 0, archived: 0 }
  for (const row of leadsRes.results ?? []) inquiryCounts[row.status] = row.cnt

  return {
    days: safeDays,
    totals: {
      pageViews: counts.page_view ?? 0,
      workOpens: counts.work_open ?? 0,
      workPlays: counts.work_play ?? 0,
      contactOpens: counts.contact_open ?? 0,
      wechatCopies: counts.wechat_copy ?? 0,
      pdfDownloads: counts.pdf_download ?? 0,
      inquirySubmits: counts.inquiry_submit ?? 0,
      shareCopies: counts.share_copy ?? 0,
    },
    inquiries: inquiryCounts,
    topWorks: Array.from(workStatsMap.values()).sort((a, b) => b.opens + b.plays - (a.opens + a.plays)),
    dailyViews: dailyRes.results ?? [],
    localeBreakdown: localeRes.results ?? [],
  }
}
