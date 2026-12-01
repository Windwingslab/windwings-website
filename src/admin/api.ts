import type { ApiProjectDto, PublicBranding, ServiceItem } from '../data'

export interface AdminSession {
  authenticated: boolean
  username: string
  storage: 'r2' | 'd1'
  maxUploadMb: number
  hasEmailKey: boolean
  hasWebhook: boolean
  hasTurnstile: boolean
}

export interface AdminBranding extends PublicBranding {
  notifyEmailTo: string
  notifyWebhookUrl: string
}

export interface AdminInquiry {
  id: string
  name: string
  company: string
  contactChannel: 'wechat' | 'email' | 'phone'
  contactValue: string
  projectTypes: string[]
  timeline: string
  budget: string
  message: string
  locale: 'zh' | 'en'
  sourceWorkId: string
  status: 'new' | 'contacted' | 'archived'
  notes: string
  notifyStatus: string
  createdAt: string
  updatedAt: string
}

export interface AdminAnalytics {
  days: number
  totals: {
    pageViews: number
    workOpens: number
    workPlays: number
    contactOpens: number
    wechatCopies: number
    pdfDownloads: number
    inquirySubmits: number
    shareCopies: number
  }
  inquiries: {
    new: number
    contacted: number
    archived: number
  }
  topWorks: Array<{ id: string; opens: number; plays: number; shares: number }>
  dailyViews: Array<{ day: string; views: number }>
  localeBreakdown: Array<{ locale: string; views: number; wechat_views: number }>
}

export async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof ArrayBuffer) && !(init.body instanceof Uint8Array) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers,
  })
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T
  if (!res.ok) {
    throw new Error(data.error || `请求失败（HTTP ${res.status}）`)
  }
  return data
}

export async function uploadMediaChunked(
  file: File,
  key: string,
  onProgress?: (percent: number, label: string) => void,
): Promise<{ url: string; storage: 'r2' | 'd1'; sizeBytes: number }> {
  onProgress?.(2, '初始化上传…')
  const init = await adminRequest<{
    ok: boolean
    key: string
    contentType: string
    chunkSize: number
    chunkCount: number
    storage: 'r2' | 'd1'
    r2UploadId?: string
  }>('/api/admin/media/init', {
    method: 'POST',
    body: JSON.stringify({
      key,
      sizeBytes: file.size,
      contentType: file.type || undefined,
    }),
  })

  const parts: Array<{ partNumber: number; etag: string }> = []
  for (let index = 0; index < init.chunkCount; index++) {
    const start = index * init.chunkSize
    const end = Math.min(file.size, start + init.chunkSize)
    const slice = await file.slice(start, end).arrayBuffer()
    const params = new URLSearchParams({
      key: init.key,
      index: String(index),
      contentType: init.contentType,
    })
    if (init.r2UploadId) params.set('r2UploadId', init.r2UploadId)

    const pct = Math.min(95, Math.round(((index + 0.5) / init.chunkCount) * 90) + 5)
    onProgress?.(pct, `上传分片 ${index + 1}/${init.chunkCount}…`)

    const res = await fetch(`/api/admin/media/chunk?${params.toString()}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: slice,
    })
    const partData = (await res.json().catch(() => ({}))) as { ok?: boolean; partNumber?: number; etag?: string; error?: string }
    if (!res.ok || !partData.ok) {
      throw new Error(partData.error || `分片 ${index + 1} 上传失败`)
    }
    if (partData.etag && partData.partNumber) {
      parts.push({ partNumber: partData.partNumber, etag: partData.etag })
    }
  }

  onProgress?.(98, '校验并完成写入…')
  const done = await adminRequest<{ ok: boolean; url: string; storage: 'r2' | 'd1'; sizeBytes: number }>(
    '/api/admin/media/complete',
    {
      method: 'POST',
      body: JSON.stringify({
        key: init.key,
        contentType: init.contentType,
        sizeBytes: file.size,
        chunkSize: init.chunkSize,
        chunkCount: init.chunkCount,
        r2UploadId: init.r2UploadId,
        parts,
      }),
    },
  )
  onProgress?.(100, '上传完成')
  return { url: done.url, storage: done.storage, sizeBytes: done.sizeBytes }
}

export type { ApiProjectDto, ServiceItem }
