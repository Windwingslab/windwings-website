#!/usr/bin/env node
/**
 * 构建前把 作品素材/<id>/ 缺省文件补进 public/works/<id>/。
 * public/works 里已有的文件（含后台新上传）优先，不覆盖。
 */
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const sourceRoot = join(root, '作品素材')
const targetRoot = join(root, 'public', 'works')

if (existsSync(sourceRoot)) {
  mkdirSync(targetRoot, { recursive: true })
  for (const id of readdirSync(sourceRoot)) {
    const fromDir = join(sourceRoot, id)
    if (!statSync(fromDir).isDirectory()) continue
    const toDir = join(targetRoot, id)
    mkdirSync(toDir, { recursive: true })
    for (const file of readdirSync(fromDir)) {
      if (file === 'preview.mp4') continue
      const from = join(fromDir, file)
      const to = join(toDir, file)
      if (existsSync(to)) continue
      cpSync(from, to)
      console.log(`sync-works: ${id}/${file}`)
    }
  }
}

// Emit exact byte sizes for bundled static MP4s so Cloudflare Worker can always serve HTTP 206 Range streams (iOS Safari/WeChat)
const videoSizes = {}
if (existsSync(targetRoot)) {
  for (const id of readdirSync(targetRoot)) {
    const dir = join(targetRoot, id)
    if (!statSync(dir).isDirectory()) continue
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.mp4')) continue
      videoSizes[`/works/${id}/${file}`] = statSync(join(dir, file)).size
    }
  }
}
const workerDir = join(root, 'worker')
if (existsSync(workerDir)) {
  writeFileSync(join(workerDir, 'static-video-sizes.json'), `${JSON.stringify(videoSizes, null, 2)}\n`)
}
console.log('sync-works: done')
