// Same-game ticket checks for private purchase lots (static want list +
// auction watchlist). Pure functions, no React; the one fetch helper takes
// the Supabase client as an argument.
//
// GAME identity vs PHYSICAL ticket identity:
//  - A game key names a game: `ws:<year>:<game>` (MLB World Series year +
//    game number) or `date:<YYYY-MM-DD>` (exact calendar date).
//  - A lot identity names one physical auction lot: `<house>:<lotId>` from
//    the allow-listed URL parser, so the same lot on both lists is never
//    reported as a duplicate of itself.
//
// Conservative by design: a lot gets game keys only when its TITLE names the
// game unambiguously (one MLB World Series year + explicit Game N list, or an
// exact calendar date with a 4-digit year). Collections, ranges, phantom /
// reprint tickets, other "World Series" competitions, conflicting game
// mentions and 2-digit years come back as `review`, never as "not owned".

import { parseLotUrl } from './auctionWatchlist.js'
import {
  ANY_GAME_RE, GAME_LIST_RE, GAME_RANGE_RE, OTHER_SERIES_RE, WORLD_SERIES_RE,
} from './wsTicketOpportunities.js'

const TICKET_RE = /\b(?:tickets?|stubs?)\b/i
const PROGRAM_RE = /\b(?:programs?|scorecards?|score\s*cards?)\b/i
// Multi-ticket lots, non-genuine tickets, and ticket products that don't name a game.
const REVIEW_TERMS = [
  [/\b(?:collection|archive|group|lot\s+of|trio|quartet|assortment|assorted|various|run\s+of|set\s+of)\b/i, 'Collection / multi-ticket lot'],
  [/\(\s*\d+\s*\)/, 'Collection / multi-ticket lot'],
  [/\b(?:phantom|reprints?|replicas?|facsimiles?)\b/i, 'Phantom or reproduction ticket'],
  [/\b(?:season\s+tickets?|ticket\s+books?|strip\s+of)\b/i, 'Season ticket / ticket book'],
]
const YEAR_RANGE_RE = /\b(?:18|19|20)\d{2}\s*(?:[-–—/]|to|through|thru)\s*(?:\d{4}|\d{2})\b/i
const YEAR_RE = /\b(18[6-9]\d|19\d{2}|20\d{2})\b/g

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
}
const MONTH_ALT = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|')
const DAY = '\\d{1,2}(?:st|nd|rd|th)?(?!\\d)'
// "July 6, 1941" · "Oct. 5th 1941" · "July 6 and 7, 1941" (one month, listed days)
const MONTH_DATE_RE = new RegExp(`\\b(${MONTH_ALT})\\.?\\s+(${DAY}(?:\\s*(?:,|&|and)\\s*${DAY})*),?\\s+(\\d{4})\\b`, 'gi')
const NUMERIC_DATE_RE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g // M/D/YYYY
const ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g
const TWO_DIGIT_YEAR_DATE_RE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2}(?![\d/.-])/

const pad = n => String(n).padStart(2, '0')

function isoDate(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

/** Exact calendar dates written in a title. Returns { dates: string[], rest, invalid } */
export function extractTitleDates(title) {
  const dates = []
  let invalid = false
  const push = iso => { if (!iso) invalid = true; else if (!dates.includes(iso)) dates.push(iso) }
  let rest = title.replace(MONTH_DATE_RE, (_, mon, days, y) => {
    for (const d of days.split(/\s*(?:,|&|and)\s*/i)) push(isoDate(Number(y), MONTHS[mon.toLowerCase()], parseInt(d, 10)))
    return ' '
  })
  rest = rest.replace(NUMERIC_DATE_RE, (_, m, d, y) => { push(isoDate(Number(y), Number(m), Number(d))); return ' ' })
  rest = rest.replace(ISO_DATE_RE, (_, y, m, d) => { push(isoDate(Number(y), Number(m), Number(d))); return ' ' })
  return { dates, rest, invalid }
}

export const wsKey = (year, game) => `ws:${year}:${game}`
export const dateKey = iso => `date:${iso}`

/** "1963 WS Game 1" · "Oct 2, 1963" */
export function formatGameKey(key) {
  const [kind, a, b] = key.split(':')
  if (kind === 'ws') return `${a} World Series Game ${b}`
  if (kind === 'date') {
    const [y, m, d] = a.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  }
  return key
}

const review = reason => ({ kind: 'review', reason })

/**
 * Classify a purchase-lot title.
 * @returns {{ kind: 'not_ticket' }
 *   | { kind: 'review', reason: string }
 *   | { kind: 'identified', withProgram: boolean, games: { label: string, keys: string[] }[] }}
 */
export function parseTicketLotGames(title) {
  if (typeof title !== 'string') return { kind: 'not_ticket' }
  const t = title.replace(/\s+/g, ' ').trim()
  if (!TICKET_RE.test(t)) return { kind: 'not_ticket' }

  for (const [re, reason] of REVIEW_TERMS) if (re.test(t)) return review(reason)
  if (TWO_DIGIT_YEAR_DATE_RE.test(t)) return review('Date has a 2-digit year')

  const { dates, rest, invalid } = extractTitleDates(t)
  if (invalid) return review('Date in title is not a real calendar date')
  if (YEAR_RANGE_RE.test(rest)) return review('Year range in title')
  if (GAME_RANGE_RE.test(t)) return review('Game range in title')
  const withProgram = PROGRAM_RE.test(t)

  if (WORLD_SERIES_RE.test(t)) {
    if (OTHER_SERIES_RE.test(t)) return review('Not an MLB World Series')
    const list = t.match(GAME_LIST_RE)
    if (list) {
      const years = new Set([...rest.matchAll(YEAR_RE)].map(m => Number(m[1])))
      for (const d of dates) years.add(Number(d.slice(0, 4)))
      if (years.size !== 1) return review('More than one year in title')
      const [year] = years
      const games = [...new Set(list[1].split(/\s*(?:,|&|and|\/)\s*/i).map(Number))].sort((a, b) => a - b)
      if (games.some(g => !Number.isInteger(g) || g < 1 || g > 9)) return review('Game number out of range')
      for (const m of t.matchAll(ANY_GAME_RE)) {
        if (!games.includes(Number(m[1]))) return review('Conflicting game numbers in title')
      }
      // A single explicit date can only be tied to a single listed game.
      if (dates.length > 1 || (dates.length === 1 && games.length > 1)) return review('Dates and game numbers can’t be paired')
      return {
        kind: 'identified',
        withProgram,
        games: games.map(g => ({
          label: `${year} World Series Game ${g}`,
          keys: dates.length === 1 ? [wsKey(year, g), dateKey(dates[0])] : [wsKey(year, g)],
        })),
      }
    }
    // A World Series mention without a game list still identifies a game by exact date.
    if (dates.length === 0) return review('World Series game number not stated')
  }

  if (dates.length === 0) return review('No World Series game number or exact date in title')
  return {
    kind: 'identified',
    withProgram,
    games: dates.map(d => ({ label: formatGameKey(dateKey(d)), keys: [dateKey(d)] })),
  }
}

/** Game keys for one game_context row. */
export function gameContextKeys(gc) {
  if (!gc) return []
  const keys = []
  if (gc.game_type === 'world_series' && Number.isInteger(gc.season_year) && Number.isInteger(gc.series_game_number)) {
    keys.push(wsKey(gc.season_year, gc.series_game_number))
  }
  const iso = typeof gc.game_date === 'string' ? gc.game_date.slice(0, 10) : null
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) keys.push(dateKey(iso))
  return keys
}

/** Physical lot identity: `<house>:<lotId>` for allow-listed URLs, else the trimmed URL. */
export function lotIdentity(url) {
  if (typeof url !== 'string' || !url.trim()) return null
  const parsed = parseLotUrl(url)
  return parsed.error ? url.trim().toLowerCase() : `${parsed.house}:${parsed.lotId}`
}

export const fromWantLot = lot => ({
  uid: `want:${lot.id}`,
  source: 'want',
  id: lot.id,
  title: lot.title ?? '',
  url: lot.url ?? null,
  identity: lotIdentity(lot.url) ?? `want:${lot.id}`,
})

export const fromWatchLot = lot => ({
  uid: `watch:${lot.id}`,
  source: 'watch',
  id: lot.id,
  title: lot.title ?? '',
  url: lot.source_url || lot.canonical_url || null,
  identity: (lot.house && lot.lot_id ? `${lot.house}:${lot.lot_id}` : null) ?? lotIdentity(lot.canonical_url) ?? `watch:${lot.id}`,
})

// One-hop key aliases from owned game contexts (a WS game_context that also
// has a game_date makes `ws:1963:1` and `date:1963-10-02` the same game).
function buildAliases(ownedLinks) {
  const aliases = new Map()
  for (const link of ownedLinks) {
    for (const k of link.keys) {
      if (!aliases.has(k)) aliases.set(k, new Set())
      for (const other of link.keys) if (other !== k) aliases.get(k).add(other)
    }
  }
  return aliases
}

function expandKeys(keys, aliases) {
  const out = new Set(keys)
  for (const k of keys) for (const a of aliases.get(k) ?? []) out.add(a)
  return out
}

const intersects = (a, b) => { for (const x of a) if (b.has(x)) return true; return false }

/**
 * Cross-check every ticket-bearing lot against owned tickets and every other lot.
 *
 * @param {object}   args
 * @param {object[]} args.lots   normalized lots (fromWantLot / fromWatchLot)
 * @param {{ status: 'loading'|'ready'|'error', links: object[] }} args.owned
 *        links: { itemId, title, source: 'ticket'|'sheet', isSold: boolean|null, isVisible, keys }
 *        (isSold null = sale status unknown; never read as "sold")
 * @returns {{ entries: Map<string, object>, summary: object }}
 *   entries keyed by lot uid; only ticket-bearing lots are present.
 */
export function buildSameGameReport({ lots, owned }) {
  const ownedReady = owned?.status === 'ready'
  const links = ownedReady ? owned.links ?? [] : []
  const aliases = buildAliases(links)

  const parsed = (lots ?? []).map(lot => {
    const parse = parseTicketLotGames(lot.title)
    const games = parse.kind === 'identified'
      ? parse.games.map(g => ({ ...g, expanded: expandKeys(g.keys, aliases) }))
      : []
    return { lot, parse, games }
  }).filter(p => p.parse.kind !== 'not_ticket')

  const entries = new Map()
  for (const p of parsed) {
    const sameLot = parsed.filter(o => o !== p && o.lot.identity === p.lot.identity).map(o => o.lot)

    const games = p.games.map(g => {
      const ownedMatches = []
      for (const link of links) {
        if (link.keys.some(k => g.expanded.has(k)) && !ownedMatches.some(m => m.itemId === link.itemId)) ownedMatches.push(link)
      }
      return { label: g.label, keys: g.keys, owned: ownedMatches }
    })

    const sameGameLots = []
    if (p.games.length) {
      for (const o of parsed) {
        if (o === p || o.lot.identity === p.lot.identity || !o.games.length) continue
        const shared = p.games.filter(g => o.games.some(og => intersects(g.expanded, og.expanded))).map(g => g.label)
        if (shared.length) sameGameLots.push({ lot: o.lot, games: shared })
      }
    }

    // isSold: false = confirmed in collection, true = sold, null = sale status
    // unknown (older schema without items.is_sold, or the sale lookup failed).
    // Unknown is never treated as sold: it is still a conspicuous warning.
    let ownership = 'na'
    if (p.parse.kind === 'identified') {
      const matches = games.flatMap(g => g.owned)
      ownership = !ownedReady ? (owned?.status === 'error' ? 'error' : 'loading')
        : matches.some(l => l.isSold === false) ? 'owned'
          : matches.some(l => l.isSold !== true) ? 'owned_sale_unknown'
            : matches.length ? 'sold_only'
              : 'none_found'
    }

    entries.set(p.lot.uid, {
      lot: p.lot,
      parse: p.parse,
      games,
      ownership,
      sameGameLots,
      sameLot,
      hasWarning: ownership === 'owned' || ownership === 'owned_sale_unknown' || sameGameLots.length > 0,
    })
  }

  const all = [...entries.values()]
  const summary = {
    ticketLots: all.length,
    identified: all.filter(e => e.parse.kind === 'identified').length,
    review: all.filter(e => e.parse.kind === 'review').length,
    owned: all.filter(e => e.ownership === 'owned').length,
    ownedSaleUnknown: all.filter(e => e.ownership === 'owned_sale_unknown').length,
    sameGame: all.filter(e => e.sameGameLots.length > 0).length,
    noneFound: all.filter(e => e.ownership === 'none_found').length,
    warnings: all.filter(e => e.hasWarning).length,
  }
  return { entries, summary }
}

// ─── Owned ticket lookup (authenticated client) ─────────────────────────────

// Only columns verified on the live schema. Sale status (items.is_sold,
// migration 0038) is fetched separately so an older schema without it still
// returns every owned ticket.
const GC_COLS = 'game_date, game_type, season_year, series_game_number'
const ITEM_COLS = 'id, title, is_visible'
const PAGE = 1000
const ID_CHUNK = 150
const UNDEFINED_COLUMN = '42703'

async function selectAll(build) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1)
    if (error) return { rows: [], error }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) return { rows, error: null }
  }
}

/**
 * Optional sale status for the given item ids.
 * @returns {Promise<{ status: 'known'|'unsupported'|'unavailable', sold: Map<string, boolean>, error: object|null }>}
 *   'unsupported' = items.is_sold doesn't exist (SQL 42703); 'unavailable' = other failure.
 */
export async function fetchItemSaleStatus(supabase, itemIds) {
  const ids = [...new Set(itemIds)]
  const sold = new Map()
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const { data, error } = await supabase.from('items').select('id, is_sold').in('id', ids.slice(i, i + ID_CHUNK))
    if (error) {
      return { status: error.code === UNDEFINED_COLUMN ? 'unsupported' : 'unavailable', sold: new Map(), error }
    }
    for (const r of data ?? []) if (typeof r.is_sold === 'boolean') sold.set(r.id, r.is_sold)
  }
  return { status: 'known', sold, error: null }
}

/**
 * Every owned ticket (item_tickets) and non-phantom ticket-sheet game,
 * hidden items included. Pass the Clerk-JWT client from useSupabaseClient().
 *
 * The base lookup never touches items.is_sold; a failure there is a hard
 * error (callers must not claim "not owned"). Sale status is best-effort:
 * when it can't be read, every link gets isSold: null ("sale status unknown")
 * rather than an inferred value.
 *
 * @returns {Promise<{ links: object[], error: object|null,
 *   saleStatus: 'known'|'unsupported'|'unavailable'|null, saleError: object|null }>}
 */
export async function fetchOwnedTicketGames(supabase) {
  const [tickets, sheets] = await Promise.all([
    selectAll(() => supabase
      .from('item_tickets')
      .select(`item_id, items(${ITEM_COLS}), game_context(${GC_COLS})`)
      .order('item_id')),
    selectAll(() => supabase
      .from('ticket_sheet_games')
      .select(`id, is_phantom, item_ticket_sheets(item_id, items(${ITEM_COLS})), game_context(${GC_COLS})`)
      .eq('is_phantom', false)
      .order('id')),
  ])
  const error = tickets.error ?? sheets.error
  if (error) return { links: [], error, saleStatus: null, saleError: null }

  const base = [
    ...tickets.rows.map(r => ({ itemId: r.item_id, item: r.items, source: 'ticket', gc: r.game_context })),
    ...sheets.rows
      .filter(r => !r.is_phantom && r.item_ticket_sheets?.item_id)
      .map(r => ({ itemId: r.item_ticket_sheets.item_id, item: r.item_ticket_sheets.items, source: 'sheet', gc: r.game_context })),
  ]
    .map(b => ({ ...b, keys: gameContextKeys(b.gc) }))
    .filter(b => b.itemId && b.keys.length)

  const sale = base.length
    ? await fetchItemSaleStatus(supabase, base.map(b => b.itemId))
    : { status: 'known', sold: new Map(), error: null }

  const links = base.map(b => ({
    itemId: b.itemId,
    title: b.item?.title ?? 'Untitled item',
    source: b.source,
    isSold: sale.status === 'known' && sale.sold.has(b.itemId) ? sale.sold.get(b.itemId) : null,
    isVisible: b.item?.is_visible !== false,
    keys: b.keys,
  }))
  return { links, error: null, saleStatus: sale.status, saleError: sale.error }
}
