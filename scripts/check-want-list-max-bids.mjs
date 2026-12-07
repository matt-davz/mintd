#!/usr/bin/env node
// Checks for want-list Max Bid validation, lot keys, DB-row mapping, the
// private 0043 seed, and that no max bid leaks into client-bundled files.
//
//   node scripts/check-want-list-max-bids.mjs
//
// Pure, offline: inline fixtures, the static src/data/wantlist.json, the
// seed in supabase/migrations/0043_want_list_max_bids.sql, and a scan of
// src/, public/, index.html and (if built) dist/.

import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import {
  describeMaxBidError, formatMaxBid, maxBidInputValue, parseMaxBidInput, resolveMaxBids, toMaxBidAmount, wantLotKey,
} from '../src/lib/wantListMaxBids.js'

let passed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { console.error(`✗ ${name}\n  ${e.message}`); process.exitCode = 1 }
}

const wantlist = JSON.parse(readFileSync(new URL('../src/data/wantlist.json', import.meta.url), 'utf8'))
const migration = readFileSync(new URL('../supabase/migrations/0043_want_list_max_bids.sql', import.meta.url), 'utf8')

// ── Input validation ────────────────────────────────────────────────────────

check('valid amounts parse to numbers', () => {
  const cases = [
    ['1000', 1000], ['$1,000', 1000], ['$ 1,000', 1000], ['  750 ', 750], ['750.5', 750.5], ['750.50', 750.5],
    ['0.01', 0.01], ['1,234,567.89', 1234567.89], ['9999999999.99', 9999999999.99], ['0500', 500],
  ]
  for (const [input, value] of cases) assert.deepEqual(parseMaxBidInput(input), { value }, input)
})

check('empty input clears', () => {
  for (const input of ['', '   ', null, undefined]) assert.deepEqual(parseMaxBidInput(input), { value: null })
})

check('invalid amounts are rejected with an error', () => {
  const bad = [
    '0', '0.00', '$0', '-5', '-0.01', 'abc', '1e3', 'Infinity', 'NaN', '12.345', '1.', '.5', '1,00', '10,0000',
    '1 000', '$$5', '5$', '10000000000', '99999999999.99', '1,000,000,000,000',
  ]
  for (const input of bad) {
    const r = parseMaxBidInput(input)
    assert.ok(r.error && !('value' in r), `${input} → ${JSON.stringify(r)}`)
  }
  assert.match(parseMaxBidInput('12.345').error, /two decimal/)
  assert.match(parseMaxBidInput('0').error, /greater than \$0/)
  assert.match(parseMaxBidInput('10000000000').error, /too large/)
})

check('formatting and edit prefill', () => {
  assert.equal(formatMaxBid(1000), '$1,000')
  assert.equal(formatMaxBid('750.00'), '$750')
  assert.equal(formatMaxBid('750.5'), '$750.50')
  assert.equal(formatMaxBid(null), null)
  assert.equal(formatMaxBid(0), null)
  assert.equal(maxBidInputValue('1000.00'), '1000')
  assert.equal(maxBidInputValue(750.5), '750.50')
  assert.equal(maxBidInputValue(null), '')
  assert.equal(toMaxBidAmount('-1'), null)
  assert.equal(toMaxBidAmount('abc'), null)
})

check('DB errors: missing table and auth are explicit', () => {
  assert.match(describeMaxBidError({ code: 'PGRST205', message: 'Could not find the table' }), /0043/)
  assert.match(describeMaxBidError({ code: '42P01', message: 'relation does not exist' }), /0043/)
  assert.match(describeMaxBidError({ code: '42501', message: 'permission denied' }), /Not authorized/)
  assert.equal(describeMaxBidError(null), null)
})

// ── Lot keys ────────────────────────────────────────────────────────────────

check('lot keys are canonical lot URLs', () => {
  assert.equal(wantLotKey({ url: 'https://bid.hugginsandscott.com/lots/20934/' }), 'https://bid.hugginsandscott.com/lots/20934')
  assert.equal(
    wantLotKey({ url: 'https://auction.lelands.com/bids/bidplace.aspx?itemid=139178' }),
    'https://auction.lelands.com/bids/bidplace?itemid=139178',
  )
  assert.equal(
    wantLotKey({ url: 'https://sports.ha.com/itm/x/y/a/50089-81460.s?ic4=GalleryView' }),
    'https://sports.ha.com/itm/x/y/a/50089-81460.s',
  )
  assert.equal(wantLotKey({ url: 'https://example.com/lot/1' }), 'https://example.com/lot/1') // unknown host
  assert.equal(wantLotKey({ url: 'http://example.com/lot/1' }), null)
  assert.equal(wantLotKey({ url: '' }), null)
  assert.equal(wantLotKey({}), null)
})

check('every want-list lot has a unique key', () => {
  const keys = wantlist.map(wantLotKey)
  assert.ok(keys.every(Boolean), 'lot without key')
  assert.equal(new Set(keys).size, keys.length, 'duplicate lot key')
})

// ── Private seed (migration only) ───────────────────────────────────────────

// Historical 0043 seed (Huggins & Scott Fall 2026). These lots have since
// closed and left wantlist.json, so they are only checked against the
// migration and fixture lots, never against the live want list.
const REQUESTED = [
  { id: '20934', title: '1956 World Series Game 6 ticket stub, Jackie Robinson walk-off', url: 'https://bid.hugginsandscott.com/lots/20934', amount: 1000 },
  { id: '21486', title: '1960 World Series Game 1 ticket stub, Clemente debut', url: 'https://bid.hugginsandscott.com/lots/21486', amount: 750 },
  { id: '19879', title: '1963 World Series Game 2 full ticket', url: 'https://bid.hugginsandscott.com/lots/19879', amount: 500 },
]

check('seed URLs are canonical lot keys', () => {
  for (const r of REQUESTED) assert.equal(wantLotKey({ url: r.url }), r.url)
})

check('migration seeds exactly the requested amounts, keyed by canonical URL', () => {
  const seeded = new Map([...migration.matchAll(/\('(https:\/\/[^']+)',\s*([0-9.]+)\)/g)].map(m => [m[1], Number(m[2])]))
  assert.equal(seeded.size, REQUESTED.length)
  for (const r of REQUESTED) assert.equal(seeded.get(wantLotKey({ url: r.url })), r.amount, r.url)
  assert.match(migration, /on conflict \(lot_key\) do nothing/i)
})

const sqlNoComments = migration.replace(/--[^\n]*/g, '')

check('migration: max_bid nullable with CHECK (max_bid is null or max_bid > 0)', () => {
  assert.match(sqlNoComments, /max_bid\s+numeric\(12,2\)\s*,/i)
  assert.doesNotMatch(sqlNoComments, /max_bid\s+numeric\(12,2\)\s+not null/i)
  assert.match(sqlNoComments, /alter column max_bid drop not null/i)
  const checks = [...sqlNoComments.matchAll(/check\s*\(\s*max_bid[^)]*\)/gi)].map(m => m[0].replace(/\s+/g, ' ').toLowerCase())
  assert.ok(checks.length >= 1)
  for (const c of checks) assert.equal(c, 'check (max_bid is null or max_bid > 0)')
})

check('migration: no DELETE grant/policy for authenticated; anon/PUBLIC revoked; no public view', () => {
  assert.doesNotMatch(sqlNoComments, /grant[^;]*\bdelete\b[^;]*to authenticated/i)
  assert.doesNotMatch(sqlNoComments, /create policy[^;]*for delete/i)
  assert.match(sqlNoComments, /revoke delete on public\.want_list_max_bids from authenticated/i)
  assert.doesNotMatch(sqlNoComments, /\bto anon\b|item_gallery|create (or replace )?view/i)
  assert.match(sqlNoComments, /revoke all on public\.want_list_max_bids from anon/i)
  assert.match(sqlNoComments, /revoke all on public\.want_list_max_bids from public/i)
})

// ── Privacy: no max bid in anything bundled for the browser ─────────────────

check('wantlist.json has no max-bid field on any lot', () => {
  for (const lot of wantlist) {
    for (const k of Object.keys(lot)) assert.doesNotMatch(k, /max.?bid/i, `lot ${lot.id} has ${k}`)
  }
})

const ROOT = new URL('../', import.meta.url)
function walk(rel, out = []) {
  const abs = new URL(rel, ROOT)
  if (!existsSync(abs)) return out
  if (statSync(abs).isFile()) { out.push(rel); return out }
  for (const name of readdirSync(abs)) walk(`${rel.replace(/\/$/, '')}/${name}`, out)
  return out
}

check('no client-bundled file contains a max-bid amount or seed', () => {
  const files = ['src', 'public', 'index.html', 'dist'].flatMap(p => walk(p))
    .filter(f => /\.(m?jsx?|json|html|css|svg|txt|map)$/.test(f))
  assert.ok(files.some(f => f.startsWith('src/')), 'scan found no src files')
  // A max-bid-ish key with a literal number, e.g. `max_bid: 1000`, `"maxBid":750.0`.
  const literal = /["']?max_?bid["']?\s*[:=]\s*["']?\$?\d/i
  // The seed lot keys paired with their amounts anywhere in one file.
  for (const f of files) {
    const text = readFileSync(new URL(f, ROOT), 'utf8')
    assert.doesNotMatch(text, literal, `${f} has a literal max bid`)
    for (const r of REQUESTED) {
      const pair = new RegExp(`lots/${r.id}['"\\s,)\\]]*[:=,]?\\s*\\(?\\s*${r.amount}(\\.0+)?\\b`)
      assert.doesNotMatch(text, pair, `${f} pairs lot ${r.id} with ${r.amount}`)
    }
  }
})

// ── DB-row mapping ──────────────────────────────────────────────────────────

// Static lots carry a stray max_bid here on purpose: it must be ignored.
const LOTS = [
  { id: 'a', url: 'https://bid.hugginsandscott.com/lots/1', max_bid: 1000 },
  { id: 'b', url: 'https://bid.hugginsandscott.com/lots/2', max_bid: 750 },
  { id: 'c', url: 'https://bid.collectrea.com/lots/3' },
  { id: 'd', url: '' },
]
const row = (key, max_bid) => [key, { lot_key: key, max_bid, updated_at: '2026-12-01T12:00:00Z' }]

check('loading: no amounts at all, source unavailable (static values ignored)', () => {
  const m = resolveMaxBids(LOTS, { status: 'loading', rows: new Map() })
  for (const e of m.values()) assert.deepEqual([e.amount, e.source, e.row], [null, 'unavailable', null])
  assert.equal(m.get('a').key, 'https://bid.hugginsandscott.com/lots/1')
  assert.equal(m.get('d').key, null)
})

check('error: no amounts even if stale rows are present', () => {
  const rows = new Map([row('https://bid.hugginsandscott.com/lots/1', '1.00')])
  const m = resolveMaxBids(LOTS, { status: 'error', rows })
  for (const e of m.values()) assert.deepEqual([e.amount, e.source], [null, 'unavailable'])
})

check('ready: DB rows are authoritative; NULL rows are cleared; static values ignored', () => {
  const rows = new Map([
    row('https://bid.hugginsandscott.com/lots/1', '1250.50'), // edited
    row('https://bid.hugginsandscott.com/lots/2', null), // cleared: row kept, max_bid NULL
    row('https://bid.collectrea.com/lots/3', '300.00'), // new
  ])
  const m = resolveMaxBids(LOTS, { status: 'ready', rows })
  assert.deepEqual([m.get('a').amount, m.get('a').source], [1250.5, 'saved'])
  assert.deepEqual([m.get('b').amount, m.get('b').source], [null, 'none'])
  assert.equal(m.get('b').row.max_bid, null)
  assert.deepEqual([m.get('c').amount, m.get('c').source], [300, 'saved'])
  assert.equal(m.get('a').row.updated_at, '2026-12-01T12:00:00Z')
  assert.deepEqual([m.get('d').amount, m.get('d').source], [null, 'none'])
})

check('ready with empty table: nothing shown, static values ignored', () => {
  const m = resolveMaxBids(LOTS, { status: 'ready', rows: new Map() })
  assert.ok([...m.values()].every(e => e.amount == null && e.source === 'none'))
})

check('ready: seed rows map onto fixture lots by canonical key', () => {
  const rows = new Map(REQUESTED.map(r => row(r.url, r.amount.toFixed(2))))
  const lots = [...REQUESTED.map(r => ({ id: r.id, title: r.title, url: `${r.url}/` })), ...LOTS]
  const m = resolveMaxBids(lots, { status: 'ready', rows })
  for (const r of REQUESTED) assert.deepEqual([m.get(r.id).amount, m.get(r.id).source], [r.amount, 'saved'])
  assert.equal([...m.values()].filter(e => e.amount != null).length, REQUESTED.length)
})

// ── Seed idempotence (simulated ON CONFLICT DO NOTHING over clear-as-NULL) ──

check('re-running the seed never resurrects a cleared value', () => {
  const seed = REQUESTED.map(r => ({ lot_key: r.url, max_bid: r.amount }))
  const table = new Map()
  const runSeed = () => { for (const s of seed) if (!table.has(s.lot_key)) table.set(s.lot_key, { ...s }) }
  const upsert = (lot_key, max_bid) => table.set(lot_key, { lot_key, max_bid })
  runSeed()
  upsert(REQUESTED[0].url, null) // clear
  upsert(REQUESTED[1].url, 900) // edit
  runSeed()
  assert.equal(table.get(REQUESTED[0].url).max_bid, null)
  assert.equal(table.get(REQUESTED[1].url).max_bid, 900)
  assert.equal(table.get(REQUESTED[2].url).max_bid, 500)
})

console.log(`${passed} checks passed${process.exitCode ? ' (with failures above)' : ''}`)
