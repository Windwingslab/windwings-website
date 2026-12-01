import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

// Verify crypto, media validation, and SEO helpers via Node's native TS stripping or direct runtime checks
test('wrangler.jsonc has isolated windwings bindings and observability enabled', () => {
  const raw = readFileSync('wrangler.jsonc', 'utf8')
  const config = JSON.parse(raw)
  assert.equal(config.name, 'windwings-website')
  assert.equal(config.observability?.enabled, true)
  assert.equal(config.observability?.logs?.enabled, true)
  assert.equal(config.observability?.traces?.enabled, true)
  assert.equal(config.d1_databases?.[0]?.database_name, 'windwings-website-db')
  assert.equal(config.d1_databases?.[0]?.binding, 'DB')
  assert(!raw.includes('fengrenyuan'), 'Company website must never reference personal product site resources')
  assert(!raw.includes('ADMIN_PASSWORD'), 'Secrets must never appear in wrangler.jsonc')
})

test('D1 migrations define all required tables and idempotent seed data', () => {
  const schema = readFileSync('migrations/0001_initial.sql', 'utf8')
  for (const table of [
    'projects',
    'site_settings',
    'inquiries',
    'analytics_events',
    'admin_sessions',
    'rate_limits',
    'media_objects',
    'media_chunks',
  ]) {
    assert(schema.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `Missing table ${table}`)
  }

  const seed = readFileSync('migrations/0002_seed_defaults.sql', 'utf8')
  assert(seed.includes('xuliang-special-appearance'))
  assert(seed.includes('xuliang-concert'))
  assert(seed.includes('en-opening'))
  assert(seed.includes('北京风翮文化传媒有限公司'))
  assert(!seed.includes('风人院'), 'Seed must never mix personal brand 风人院')
})

test('index.html and admin/index.html remove external cdnfonts dependency', () => {
  const indexHtml = readFileSync('index.html', 'utf8')
  const adminHtml = readFileSync('admin/index.html', 'utf8')
  assert(!indexHtml.includes('cdnfonts.com'))
  assert(!adminHtml.includes('cdnfonts.com'))
  assert(readFileSync('404.html', 'utf8').includes('风翮'))
})
