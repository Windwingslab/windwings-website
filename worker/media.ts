import { sha256Hex } from './crypto'
import staticVideoSizes from './static-video-sizes.json'
import type { WorkerEnv } from './types'

export const CHUNK_SIZE_BYTES = 512 * 1024 // 512 KiB (safely below D1 1 MiB row limit)
export const MAX_D1_MEDIA_BYTES = 25 * 1024 * 1024 // 25 MiB in D1 fallback mode
export const MAX_R2_MEDIA_BYTES = 100 * 1024 * 1024 // 100 MiB when R2 is bound

const ALLOWED_EXTENSIONS: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  pdf: 'application/pdf',
}

export function sanitizeMediaKey(rawKey: string): string | null {
  const normalized = rawKey.trim().replace(/^\/+/, '').replace(/\/+/g, '/')
  if (!normalized || normalized.includes('..') || normalized.length > 180) return null
  if (!/^[a-z0-9][a-z0-9/_-]*\.[a-z0-9]{2,5}$/i.test(normalized)) return null
  return normalized.toLowerCase()
}

export function expectedContentTypeForKey(key: string): string | null {
  const ext = key.split('.').pop()?.toLowerCase() || ''
  return ALLOWED_EXTENSIONS[ext] || null
}

export function validateMagicBytes(bytes: Uint8Array, contentType: string): boolean {
  if (bytes.length < 8) return false
  switch (contentType) {
    case 'image/jpeg':
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    case 'image/png':
      return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    case 'image/webp':
      return (
        bytes.length >= 12 &&
        String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF' &&
        String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === 'WEBP'
      )
    case 'application/pdf':
      return String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]) === '%PDF-'
    case 'video/mp4':
      return String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp'
    default:
      return false
  }
}

export function mediaStorageKind(env: WorkerEnv): 'r2' | 'd1' {
  return env.MEDIA ? 'r2' : 'd1'
}

export function maxMediaBytes(env: WorkerEnv): number {
  return env.MEDIA ? MAX_R2_MEDIA_BYTES : MAX_D1_MEDIA_BYTES
}

export async function initMediaUpload(
  env: WorkerEnv,
  rawKey: string,
  sizeBytes: number,
  contentType?: string,
): Promise<{
  key: string
  contentType: string
  chunkSize: number
  chunkCount: number
  storage: 'r2' | 'd1'
  r2UploadId?: string
}> {
  const key = sanitizeMediaKey(rawKey)
  if (!key) throw new Error('无效的文件路径，仅支持字母、数字、连字符和斜杠。')
  const expectedType = expectedContentTypeForKey(key)
  if (!expectedType) throw new Error('不支持的文件格式，仅支持 JPG、PNG、WebP、MP4 和 PDF。')
  if (contentType && contentType !== 'application/octet-stream' && contentType !== expectedType) {
    throw new Error(`文件类型与扩展名不匹配（期望 ${expectedType}）。`)
  }
  const limit = maxMediaBytes(env)
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > limit) {
    throw new Error(`文件大小超出限制（当前上限 ${Math.round(limit / 1024 / 1024)} MB）。`)
  }

  const chunkSize = env.MEDIA ? 5 * 1024 * 1024 : CHUNK_SIZE_BYTES
  const chunkCount = Math.ceil(sizeBytes / chunkSize)
  const storage = mediaStorageKind(env)

  if (env.MEDIA && chunkCount > 1) {
    const mp = await env.MEDIA.createMultipartUpload(key, {
      httpMetadata: {
        contentType: expectedType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    })
    return { key, contentType: expectedType, chunkSize, chunkCount, storage, r2UploadId: mp.uploadId }
  }

  // Clear previous D1 chunks for the same key so retries stay clean
  await env.DB.prepare('DELETE FROM media_chunks WHERE media_key = ?').bind(key).run()

  return { key, contentType: expectedType, chunkSize, chunkCount, storage }
}

export async function writeMediaChunk(
  env: WorkerEnv,
  key: string,
  index: number,
  contentType: string,
  body: ArrayBuffer,
  r2UploadId?: string,
): Promise<{ partNumber: number; etag?: string }> {
  const bytes = new Uint8Array(body)
  if (bytes.length === 0) throw new Error('上传分片不能为空。')
  if (index === 0 && !validateMagicBytes(bytes, contentType)) {
    throw new Error(`文件内容与 ${contentType} 格式签名不符，请导出真实格式后重试。`)
  }

  if (env.MEDIA) {
    if (r2UploadId) {
      const mp = env.MEDIA.resumeMultipartUpload(key, r2UploadId)
      const part = await mp.uploadPart(index + 1, bytes)
      return { partNumber: part.partNumber, etag: part.etag }
    }
    await env.MEDIA.put(key, bytes, {
      httpMetadata: {
        contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    })
    return { partNumber: 1 }
  }

  if (bytes.length > CHUNK_SIZE_BYTES + 1024) {
    throw new Error('单个分片超过 512 KB 上限。')
  }

  await env.DB
    .prepare('INSERT INTO media_chunks (media_key, chunk_index, data) VALUES (?, ?, ?) ON CONFLICT(media_key, chunk_index) DO UPDATE SET data = excluded.data')
    .bind(key, index, bytes)
    .run()

  return { partNumber: index + 1 }
}

export async function completeMediaUpload(
  env: WorkerEnv,
  params: {
    key: string
    contentType: string
    sizeBytes: number
    chunkSize: number
    chunkCount: number
    r2UploadId?: string
    parts?: Array<{ partNumber: number; etag: string }>
  },
): Promise<{ url: string; etag: string; storage: 'r2' | 'd1'; sizeBytes: number }> {
  const storage = mediaStorageKind(env)
  let etag = await sha256Hex(`${params.key}:${params.sizeBytes}:${Date.now()}`)

  if (env.MEDIA && params.r2UploadId && params.parts?.length) {
    const mp = env.MEDIA.resumeMultipartUpload(params.key, params.r2UploadId)
    const obj = await mp.complete(params.parts)
    etag = obj.etag
  } else if (!env.MEDIA) {
    const row = await env.DB
      .prepare('SELECT COUNT(*) AS cnt, SUM(LENGTH(data)) AS total FROM media_chunks WHERE media_key = ?')
      .bind(params.key)
      .first<{ cnt: number; total: number }>()
    if (!row || row.cnt !== params.chunkCount || row.total !== params.sizeBytes) {
      throw new Error('媒体分片不完整，请重新上传。')
    }
  }

  await env.DB
    .prepare(
      `INSERT INTO media_objects (key, content_type, size_bytes, chunk_size, chunk_count, etag, storage, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(key) DO UPDATE SET
         content_type = excluded.content_type,
         size_bytes = excluded.size_bytes,
         chunk_size = excluded.chunk_size,
         chunk_count = excluded.chunk_count,
         etag = excluded.etag,
         storage = excluded.storage,
         created_at = excluded.created_at`,
    )
    .bind(params.key, params.contentType, params.sizeBytes, params.chunkSize, params.chunkCount, etag, storage)
    .run()

  return {
    url: `/media/${params.key}`,
    etag,
    storage,
    sizeBytes: params.sizeBytes,
  }
}

export async function deleteMediaObject(env: WorkerEnv, rawKey: string): Promise<void> {
  const key = sanitizeMediaKey(rawKey)
  if (!key) return
  if (env.MEDIA) {
    await env.MEDIA.delete(key)
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM media_chunks WHERE media_key = ?').bind(key),
    env.DB.prepare('DELETE FROM media_objects WHERE key = ?').bind(key),
  ])
}

function parseByteRange(rangeHeader: string | null, totalSize: number): { start: number; end: number } | null {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) return null
  const [startStr, endStr] = rangeHeader.slice(6).split(',')[0].split('-')
  if (startStr === '' && endStr) {
    const suffix = Number(endStr)
    if (!Number.isFinite(suffix) || suffix <= 0) return null
    return { start: Math.max(0, totalSize - suffix), end: totalSize - 1 }
  }
  const start = Number(startStr)
  const end = endStr ? Number(endStr) : totalSize - 1
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= totalSize) {
    return null
  }
  return { start, end: Math.min(end, totalSize - 1) }
}

function toUint8Array(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (Array.isArray(value)) return new Uint8Array(value)
  return new Uint8Array(0)
}

export async function serveMediaRequest(request: Request, env: WorkerEnv, rawKey: string): Promise<Response> {
  const key = sanitizeMediaKey(rawKey)
  if (!key) return new Response('Not Found', { status: 404 })

  const isHead = request.method === 'HEAD'
  const rangeHeader = request.headers.get('Range')

  // 1) Try R2 first when bound
  if (env.MEDIA) {
    if (isHead) {
      const head = await env.MEDIA.head(key)
      if (head) {
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Type': head.httpMetadata?.contentType || expectedContentTypeForKey(key) || 'application/octet-stream',
            'Content-Length': String(head.size),
            'Accept-Ranges': 'bytes',
            ETag: head.httpEtag,
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        })
      }
    } else {
      const parsedRange = rangeHeader ? { range: request.headers } : undefined
      const obj = await env.MEDIA.get(key, parsedRange)
      if (obj) {
        const headers = new Headers()
        obj.writeHttpMetadata(headers)
        if (!headers.has('Content-Type')) {
          headers.set('Content-Type', expectedContentTypeForKey(key) || 'application/octet-stream')
        }
        headers.set('Accept-Ranges', 'bytes')
        headers.set('ETag', obj.httpEtag)
        headers.set('Cache-Control', 'public, max-age=31536000, immutable')
        if (obj.range && 'offset' in obj.range && typeof obj.range.offset === 'number') {
          const offset = obj.range.offset
          const length = obj.range.length ?? obj.size - offset
          headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${obj.size}`)
          headers.set('Content-Length', String(length))
          return new Response(obj.body, { status: 206, headers })
        }
        headers.set('Content-Length', String(obj.size))
        return new Response(obj.body, { status: 200, headers })
      }
    }
  }

  // 2) Serve from D1 chunked storage via streaming ReadableStream (never buffers full file)
  const meta = await env.DB
    .prepare('SELECT content_type, size_bytes, chunk_size, chunk_count, etag FROM media_objects WHERE key = ?')
    .bind(key)
    .first<{ content_type: string; size_bytes: number; chunk_size: number; chunk_count: number; etag: string }>()

  if (!meta) return new Response('Not Found', { status: 404 })

  const etagHeader = `"${meta.etag}"`
  if (request.headers.get('If-None-Match') === etagHeader) {
    return new Response(null, { status: 304, headers: { ETag: etagHeader } })
  }

  let start = 0
  let end = meta.size_bytes - 1
  let status = 200

  if (rangeHeader) {
    const parsed = parseByteRange(rangeHeader, meta.size_bytes)
    if (!parsed) {
      return new Response('Range Not Satisfiable', {
        status: 416,
        headers: { 'Content-Range': `bytes */${meta.size_bytes}` },
      })
    }
    start = parsed.start
    end = parsed.end
    status = 206
  }

  const contentLength = end - start + 1
  const headers = new Headers({
    'Content-Type': meta.content_type,
    'Content-Length': String(contentLength),
    'Accept-Ranges': 'bytes',
    ETag: etagHeader,
    'Cache-Control': 'public, max-age=31536000, immutable',
  })
  if (status === 206) {
    headers.set('Content-Range', `bytes ${start}-${end}/${meta.size_bytes}`)
  }
  if (meta.content_type === 'application/pdf') {
    const filename = key.split('/').pop() || 'windwings-studio-deck.pdf'
    headers.set('Content-Disposition', `inline; filename="${filename}"`)
  }

  if (isHead) {
    return new Response(null, { status, headers })
  }

  const firstChunk = Math.floor(start / meta.chunk_size)
  const lastChunk = Math.floor(end / meta.chunk_size)

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (let idx = firstChunk; idx <= lastChunk; idx++) {
          const row = await env.DB
            .prepare('SELECT data FROM media_chunks WHERE media_key = ? AND chunk_index = ?')
            .bind(key, idx)
            .first<{ data: unknown }>()
          if (!row) {
            controller.error(new Error(`Missing chunk ${idx} for ${key}`))
            return
          }
          const chunk = toUint8Array(row.data)
          const chunkStart = idx * meta.chunk_size
          const sliceStart = Math.max(0, start - chunkStart)
          const sliceEnd = Math.min(chunk.length, end - chunkStart + 1)
          controller.enqueue(chunk.subarray(sliceStart, sliceEnd))
        }
        controller.close()
      } catch (err) {
        controller.error(err)
      }
    },
  })

  return new Response(stream, { status, headers })
}

/**
 * Guarantees HTTP 206 Partial Content + Accept-Ranges for static .mp4 assets
 * even on cold Cloudflare edge POPs or workers.dev (required by iOS Safari & WeChat).
 * Streams chunks directly and cancels the upstream reader immediately past `end`.
 */
export async function serveStaticVideoWithRange(request: Request, env: WorkerEnv): Promise<Response> {
  const rangeHeader = request.headers.get('Range')
  const upstreamReq = new Request(request.url, { method: 'GET' })
  const upstream = await env.ASSETS.fetch(upstreamReq)
  if (!upstream.ok) return upstream

  const pathname = new URL(request.url).pathname
  const knownSize = (staticVideoSizes as Record<string, number>)[pathname] || 0
  const totalSize = Number(upstream.headers.get('Content-Length') || '0') || knownSize
  const baseHeaders = new Headers(upstream.headers)
  baseHeaders.set('Accept-Ranges', 'bytes')
  if (totalSize > 0) baseHeaders.set('Content-Length', String(totalSize))
  if (!baseHeaders.has('Content-Type')) baseHeaders.set('Content-Type', 'video/mp4')
  baseHeaders.set('Cache-Control', 'public, max-age=31536000, immutable')

  if (request.method === 'HEAD') {
    await upstream.body?.cancel()
    return new Response(null, { status: 200, headers: baseHeaders })
  }

  if (!rangeHeader || !Number.isFinite(totalSize) || totalSize <= 0 || !upstream.body) {
    return new Response(upstream.body, { status: upstream.status, headers: baseHeaders })
  }

  const parsed = parseByteRange(rangeHeader, totalSize)
  if (!parsed) {
    await upstream.body.cancel()
    return new Response('Range Not Satisfiable', {
      status: 416,
      headers: { 'Content-Range': `bytes */${totalSize}` },
    })
  }

  const { start, end } = parsed
  const length = end - start + 1
  baseHeaders.set('Content-Range', `bytes ${start}-${end}/${totalSize}`)
  baseHeaders.set('Content-Length', String(length))

  const reader = upstream.body.getReader()
  let offset = 0

  const sliced = new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (true) {
        const { done, value } = await reader.read()
        if (done) {
          controller.close()
          return
        }
        const chunkStart = offset
        const chunkEnd = offset + value.byteLength - 1
        offset += value.byteLength

        if (chunkEnd < start) continue
        const sliceStart = Math.max(0, start - chunkStart)
        const sliceEnd = Math.min(value.byteLength, end - chunkStart + 1)
        if (sliceEnd > sliceStart) {
          controller.enqueue(value.subarray(sliceStart, sliceEnd))
        }
        if (chunkEnd >= end) {
          await reader.cancel()
          controller.close()
          return
        }
        if (sliceEnd > sliceStart) return
      }
    },
    async cancel() {
      await reader.cancel()
    },
  })

  return new Response(sliced, { status: 206, headers: baseHeaders })
}
