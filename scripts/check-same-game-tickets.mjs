#!/usr/bin/env node
// Checks for the same-game ticket title parser and duplicate grouping.
//
//   node scripts/check-same-game-tickets.mjs
//
// Pure, offline: inline fixtures plus the static src/data/wantlist.json.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  buildSameGameReport, fetchOwnedTicketGames, fromWantLot, fromWatchLot, gameContextKeys, lotIdentity, parseTicketLotGames,
} from '../src/lib/sameGameTickets.js'

let passed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { console.error(`✗ ${name}\n  ${e.message}`); process.exitCode = 1 }
}
const keysOf = title => {
  const p = parseTicketLotGames(title)
  return p.kind === 'identified' ? p.games.map(g => g.keys) : p.kind
}

// ── Title parsing: identified ───────────────────────────────────────────────

const IDENTIFIED = [
  ['1960 World Series Game 1 ticket stub, Clemente debut', [['ws:1960:1']]],
  ['1963 Yankees–Dodgers World Series Games 1 and 2 ticket stub pair, Koufax 15 strikeouts in Game 1', [['ws:1963:1'], ['ws:1963:2']]],
  ['1923 WORLD SERIES GAMES 2 & 6 TICKET STUBS', [['ws:1923:2'], ['ws:1923:6']]],
  ['1941 World Series Game 4 Mickey Owen dropped third strike ticket stub, PSA VG-EX 4 (Pop 2, one higher)', [['ws:1941:4']]],
  ['1951 World Series Game 1 ticket stub (PSA VG 3) and program, Mickey Mantle and Willie Mays World Series debuts', [['ws:1951:1']]],
  ['1948 World Series Game 5 ticket stub, Satchel Paige\'s only WS game, PSA Good 2', [['ws:1948:5']]],
  ['July 6, 1941 Yankees program and ticket stub pair, DiMaggio 47th and 48th consecutive hits', [['date:1941-07-06']]],
  ['September 25, 2014 Yankees–Orioles full ticket PSA MINT 9, Derek Jeter final home game', [['date:2014-09-25']]],
  ['Oct. 8th, 1956 Larsen perfect game ticket stub', [['date:1956-10-08']]],
  ['10/8/1956 ticket stub', [['date:1956-10-08']]],
  ['1956-10-08 full ticket', [['date:1956-10-08']]],
  ['July 6 and 7, 1941 ticket stubs', [['date:1941-07-06'], ['date:1941-07-07']]],
  ['1956 World Series Game 5 ticket stub, October 8, 1956', [['ws:1956:5', 'date:1956-10-08']]],
  ['October 8, 1956 World Series ticket stub, Larsen perfect game', [['date:1956-10-08']]], // WS + date, no game number
]
for (const [title, keys] of IDENTIFIED) check(`identified: ${title}`, () => assert.deepEqual(keysOf(title), keys))

check('ticket + program pair flagged withProgram', () => {
  assert.equal(parseTicketLotGames('July 6, 1941 Yankees program and ticket stub pair').withProgram, true)
  assert.equal(parseTicketLotGames('1960 World Series Game 1 ticket stub').withProgram, false)
})

// ── Title parsing: needs review (never "not owned") ─────────────────────────

const REVIEW = [
  '1952–1961 Yankees World Series ticket stub PSA-graded trio',
  '1947-57 World Series New York Yankees Ticket Stub Collection (15) — 1947, 1949, 1952 (4), 1955 (2), 1956 (3), 1957 (4)',
  '1950-53 New York Yankees World Series Ticket Collection (5) — covers 4 consecutive WS championships',
  '1961 Mantle and Maris program and ticket collection',
  '1941 World Series ticket stub', // no game number
  '1955 World Series Games 3-5 ticket stubs',
  '1962 World Series Game 7 ticket stub with 1963 Game 1 stub', // two years
  '1958 World Series Game 7 ticket stub, Game 6 rain check', // conflicting game
  '1957 Little League World Series Game 2 ticket',
  '1977 College World Series Game 1 ticket stub',
  '1943 Negro League World Series Game 2 ticket stub',
  '1936 World Series Game 2 phantom ticket',
  '1932 World Series Game 3 reprint ticket stub',
  'World Series Game 4 ticket stub', // no year
  '1999 World Series Game 10 ticket',
  '9/21/90 Ken Griffey Jr. ticket stub', // 2-digit year
  'February 30, 1950 ticket stub', // impossible date
  '2003 ALCS Game 7 ticket stub, Aaron Boone', // non-WS game number, no date
  '1961 Yankees season ticket book',
  '1956 World Series Games 1 and 2 ticket stubs, October 3, 1956', // date can't be paired
]
for (const title of REVIEW) check(`review: ${title}`, () => assert.equal(parseTicketLotGames(title).kind, 'review'))

for (const title of ['1927 Yankees World Series program', '1926 Ruth and Hornsby World Series Type I photo', '', null]) {
  check(`not ticket: ${title}`, () => assert.equal(parseTicketLotGames(title).kind, 'not_ticket'))
}

// ── game_context keys ───────────────────────────────────────────────────────

check('gc keys: WS + date', () => assert.deepEqual(
  gameContextKeys({ game_type: 'world_series', season_year: 1963, series_game_number: 1, game_date: '1963-10-02' }),
  ['ws:1963:1', 'date:1963-10-02']))
check('gc keys: regular season → date only', () => assert.deepEqual(
  gameContextKeys({ game_type: 'regular_season', season_year: 1941, series_game_number: 1, game_date: '1941-07-06' }),
  ['date:1941-07-06']))
check('gc keys: WS without game number → date only', () => assert.deepEqual(
  gameContextKeys({ game_type: 'world_series', season_year: 1963, series_game_number: null, game_date: '1963-10-02' }),
  ['date:1963-10-02']))

// ── Lot identity ────────────────────────────────────────────────────────────

check('identity: same lot across URL forms', () => {
  assert.equal(lotIdentity('https://auction.lelands.com/bids/bidplace.aspx?itemid=138859'), lotIdentity('https://auction.lelands.com/bids/bidplace?itemid=138859'))
  assert.equal(lotIdentity('https://bid.collectrea.com/lots/210386'), 'rea:210386')
  assert.equal(fromWatchLot({ id: 'u1', house: 'rea', lot_id: '210386', title: 'x' }).identity, 'rea:210386')
})

// ── Duplicate grouping ──────────────────────────────────────────────────────

const want = (id, title, url = `https://bid.collectrea.com/lots/${id}`) => fromWantLot({ id, title, url })
const watch = (id, title, lotId) => fromWatchLot({ id, title, house: 'rea', lot_id: lotId, canonical_url: `https://bid.collectrea.com/lots/${lotId}`, source_url: `https://bid.collectrea.com/lots/${lotId}` })
const owned = (itemId, gc, extra = {}) => ({ itemId, title: `Item ${itemId}`, source: 'ticket', isSold: false, isVisible: true, keys: gameContextKeys(gc), ...extra })

const LOTS = [
  want('1', '1963 World Series Game 1 Koufax-signed ticket stub'),
  want('2', '1963 Yankees–Dodgers World Series Games 1 and 2 ticket stub pair'),
  want('3', '1960 World Series Game 1 ticket stub'),
  want('4', '1952–1961 Yankees World Series ticket stub PSA-graded trio'),
  want('5', '1927 Yankees World Series program'),
  watch('w3', '1960 World Series Game 1 ticket stub', '3'), // SAME physical lot as want 3
  watch('w9', 'October 2, 1963 ticket stub', '9'), // same game as 1963 G1, by date (via owned alias)
  want('6', '1941 World Series Game 4 ticket stub'),
  want('7', '1956 World Series Game 6 ticket stub'),
]
const OWNED = [
  owned('A', { game_type: 'world_series', season_year: 1963, series_game_number: 1, game_date: '1963-10-02' }),
  owned('B', { game_type: 'world_series', season_year: 1941, series_game_number: 4, game_date: '1941-10-05' }, { isSold: true }),
]

const ready = buildSameGameReport({ lots: LOTS, owned: { status: 'ready', links: OWNED } })
const e = uid => ready.entries.get(uid)

check('grouping: non-ticket lots excluded', () => assert.equal(ready.entries.has('want:5'), false))
check('grouping: owned game flagged with item link', () => {
  assert.equal(e('want:1').ownership, 'owned')
  assert.deepEqual(e('want:1').games[0].owned.map(l => l.itemId), ['A'])
  assert.equal(e('want:2').ownership, 'owned') // Game 1 of the pair
  assert.deepEqual(e('want:2').games.map(g => g.owned.length), [1, 0])
})
check('grouping: same-game lots across lists, multi-game lot, date alias', () => {
  assert.deepEqual(e('want:1').sameGameLots.map(s => s.lot.uid).sort(), ['want:2', 'watch:w9'])
  assert.deepEqual(e('want:2').sameGameLots.map(s => [s.lot.uid, s.games]), [
    ['want:1', ['1963 World Series Game 1']],
    ['watch:w9', ['1963 World Series Game 1']],
  ])
  assert.equal(e('watch:w9').ownership, 'owned')
})
check('grouping: identical URL is the same lot, not a duplicate', () => {
  assert.deepEqual(e('want:3').sameGameLots, [])
  assert.deepEqual(e('want:3').sameLot.map(l => l.uid), ['watch:w3'])
  assert.deepEqual(e('watch:w3').sameGameLots, [])
  assert.equal(e('want:3').ownership, 'none_found')
  assert.equal(e('want:3').hasWarning, false)
})
check('grouping: review lots get no ownership claim', () => {
  assert.equal(e('want:4').parse.kind, 'review')
  assert.equal(e('want:4').ownership, 'na')
  assert.deepEqual(e('want:4').sameGameLots, [])
})
check('grouping: sold-only match is not "owned"', () => {
  assert.equal(e('want:6').ownership, 'sold_only')
  assert.equal(e('want:6').hasWarning, false)
})
check('grouping: summary counts', () => assert.deepEqual(ready.summary, {
  ticketLots: 8, identified: 7, review: 1, owned: 3, ownedSaleUnknown: 0, sameGame: 3, noneFound: 3, warnings: 3,
}))

// ── Older schema: no items.is_sold → sale status unknown (isSold: null) ─────

const OWNED_UNKNOWN = OWNED.map(l => ({ ...l, isSold: null }))
const oldSchema = buildSameGameReport({ lots: LOTS, owned: { status: 'ready', links: OWNED_UNKNOWN } })
check('old schema: unknown sale status is a warning, never "sold" or "none"', () => {
  const x = oldSchema.entries.get('want:6') // owned item B was sold on the new schema
  assert.equal(x.ownership, 'owned_sale_unknown')
  assert.equal(x.hasWarning, true)
  assert.deepEqual(x.games[0].owned.map(l => [l.itemId, l.isSold]), [['B', null]])
  assert.equal(oldSchema.entries.get('want:1').ownership, 'owned_sale_unknown')
  assert.equal(oldSchema.entries.get('want:3').ownership, 'none_found') // lookup succeeded, no match
})
check('old schema: summary separates sale-unknown matches', () => assert.deepEqual(oldSchema.summary, {
  ticketLots: 8, identified: 7, review: 1, owned: 0, ownedSaleUnknown: 4, sameGame: 3, noneFound: 3, warnings: 4,
}))
check('mixed: one confirmed unsold link wins over unknown', () => {
  const r = buildSameGameReport({
    lots: [want('1', '1963 World Series Game 1 ticket stub')],
    owned: { status: 'ready', links: [OWNED_UNKNOWN[0], { ...OWNED[0], itemId: 'C' }] },
  })
  assert.equal(r.entries.get('want:1').ownership, 'owned')
})

// ── fetchOwnedTicketGames against a fake Supabase client ────────────────────

// Minimal PostgREST-ish builder: records the select string, resolves per table.
function fakeClient({ isSoldColumn, saleError = null }) {
  const calls = []
  const rowsFor = (table, cols) => {
    if (table === 'item_tickets') {
      return [
        { item_id: 'T1', items: { id: 'T1', title: 'Ticket one', is_visible: true }, game_context: { game_type: 'world_series', season_year: 1963, series_game_number: 1, game_date: '1963-10-02' } },
        { item_id: 'T2', items: { id: 'T2', title: 'No game', is_visible: false }, game_context: null },
      ]
    }
    if (table === 'ticket_sheet_games') {
      return [{ id: 's1', is_phantom: false, item_ticket_sheets: { item_id: 'S1', items: { id: 'S1', title: 'Sheet', is_visible: false } }, game_context: { game_type: 'regular_season', season_year: 1941, series_game_number: null, game_date: '1941-07-06' } }]
    }
    if (table === 'items') {
      if (cols.includes('is_sold') && !isSoldColumn) return { error: { code: '42703', message: 'column items.is_sold does not exist' } }
      if (saleError) return { error: saleError }
      return [{ id: 'T1', is_sold: false }, { id: 'S1', is_sold: true }]
    }
    return []
  }
  return {
    calls,
    from(table) {
      let cols = ''
      const q = {
        select(c) { cols = c; calls.push([table, c]); if (/is_sold/.test(c) && table !== 'items') throw new Error('is_sold in base query'); return q },
        order() { return q }, eq() { return q }, in() { return q }, range() { return q },
        then(res, rej) {
          const r = rowsFor(table, cols)
          return Promise.resolve(Array.isArray(r) ? { data: r, error: null } : { data: null, error: r.error }).then(res, rej)
        },
      }
      return q
    },
  }
}

const asyncChecks = []
const checkAsync = (name, fn) => asyncChecks.push(fn().then(() => { passed++ }, err => { console.error(`✗ ${name}\n  ${err.message}`); process.exitCode = 1 }))

checkAsync('fetch: old schema (42703) → links with isSold null, no error', async () => {
  const r = await fetchOwnedTicketGames(fakeClient({ isSoldColumn: false }))
  assert.equal(r.error, null)
  assert.equal(r.saleStatus, 'unsupported')
  assert.deepEqual(r.links.map(l => [l.itemId, l.source, l.isSold, l.isVisible]), [['T1', 'ticket', null, true], ['S1', 'sheet', null, false]])
  const rep = buildSameGameReport({ lots: [want('9', '1963 World Series Game 1 ticket stub'), want('8', 'July 6, 1941 ticket stub')], owned: { status: 'ready', links: r.links } })
  assert.equal(rep.entries.get('want:9').ownership, 'owned_sale_unknown')
  assert.equal(rep.entries.get('want:8').ownership, 'owned_sale_unknown')
})
checkAsync('fetch: new schema → sold flags preserved, sold-only behaviour', async () => {
  const r = await fetchOwnedTicketGames(fakeClient({ isSoldColumn: true }))
  assert.equal(r.saleStatus, 'known')
  assert.deepEqual(r.links.map(l => [l.itemId, l.isSold]), [['T1', false], ['S1', true]])
  const rep = buildSameGameReport({ lots: [want('9', '1963 World Series Game 1 ticket stub'), want('8', 'July 6, 1941 ticket stub')], owned: { status: 'ready', links: r.links } })
  assert.equal(rep.entries.get('want:9').ownership, 'owned')
  assert.equal(rep.entries.get('want:8').ownership, 'sold_only')
})
checkAsync('fetch: other sale-lookup failure → unknown, not sold / not an error', async () => {
  const r = await fetchOwnedTicketGames(fakeClient({ isSoldColumn: true, saleError: { code: '500', message: 'boom' } }))
  assert.equal(r.error, null)
  assert.equal(r.saleStatus, 'unavailable')
  assert.ok(r.links.every(l => l.isSold === null))
})
checkAsync('fetch: base lookup failure is an error with no links', async () => {
  const client = fakeClient({ isSoldColumn: true })
  const from = client.from.bind(client)
  client.from = t => (t === 'item_tickets'
    ? { select() { return this }, order() { return this }, range() { return this }, then: (res) => Promise.resolve({ data: null, error: { code: 'PGRST205', message: 'missing' } }).then(res) }
    : from(t))
  const r = await fetchOwnedTicketGames(client)
  assert.equal(r.error.code, 'PGRST205')
  assert.deepEqual(r.links, [])
  const rep = buildSameGameReport({ lots: [want('9', '1963 World Series Game 1 ticket stub')], owned: { status: 'error', links: [] } })
  assert.equal(rep.entries.get('want:9').ownership, 'error')
})

check('ownership lookup failed → never "none_found"', () => {
  const r = buildSameGameReport({ lots: LOTS, owned: { status: 'error', links: [] } })
  const states = new Set([...r.entries.values()].map(x => x.ownership))
  assert.equal(states.has('none_found'), false)
  assert.equal(r.entries.get('want:7').ownership, 'error')
  assert.equal(r.summary.noneFound, 0)
  // Lot-vs-lot duplicates still work without ownership
  assert.deepEqual(r.entries.get('want:1').sameGameLots.map(s => s.lot.uid), ['want:2'])
})
check('ownership loading → "loading"', () => {
  const r = buildSameGameReport({ lots: LOTS, owned: { status: 'loading', links: [] } })
  assert.equal(r.entries.get('want:7').ownership, 'loading')
})

// ── Real static want list: sanity (no crash, every collection flagged) ──────

check('wantlist.json: collections need review, WS/date lots identified', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/wantlist.json', import.meta.url), 'utf8'))
  const r = buildSameGameReport({ lots: data.map(fromWantLot), owned: { status: 'ready', links: [] } })
  for (const x of r.entries.values()) {
    if (/collection|trio/i.test(x.lot.title)) assert.equal(x.parse.kind, 'review', x.lot.title)
  }
  const ids = [...r.entries.values()].filter(x => x.parse.kind === 'identified').map(x => x.lot.title)
  assert.ok(ids.includes('1963 World Series Game 1 Koufax-signed ticket stub'))
  assert.ok(r.summary.sameGame >= 2) // 1963 G1 / G2 lots overlap the Games 1 and 2 pair
})

await Promise.all(asyncChecks)
console.log(process.exitCode ? `FAILED (${passed} passed)` : `✓ ${passed} checks passed`)
