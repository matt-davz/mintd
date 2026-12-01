// Want-list Max Bid helpers: input validation, stable lot keys and the
// DB-row → lot mapping. Pure functions, no React.
//
// Max bids live ONLY in the private `want_list_max_bids` table (migration
// 0043), keyed by canonical lot URL. They are private: never add them (or any
// fallback/initial value) to src/data/wantlist.json or any other file bundled
// into the browser JS. While the table is loading or unavailable, no amounts
// are shown at all.

import { parseLotUrl } from './auctionWatchlist.js'

// numeric(12,2) holds up to 9,999,999,999.99.
const MAX_INTEGER_DIGITS = 10

export const MAX_BID_HINT = 'Max Bid is a planning limit for each lot, not a bid placed with the auction house.'

/**
 * Validate a typed max bid (USD). Accepts "$1,000", "1000", "750.5", "750.50".
 * Returns { value: number } for a valid positive amount, { value: null } for an
 * empty input (clear), or { error } when invalid.
 */
export function parseMaxBidInput(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return { value: null }
  const cleaned = raw.replace(/^\$\s*/, '')
  const plain = /^\d+(\.\d{1,2})?$/
  const grouped = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/
  if (!plain.test(cleaned) && !grouped.test(cleaned)) {
    return { error: /\.\d{3,}$/.test(cleaned)
      ? 'Use at most two decimal places (cents).'
      : 'Enter a dollar amount, e.g. 1000 or $1,000.50.' }
  }
  const digits = cleaned.replace(/,/g, '')
  if (digits.split('.')[0].replace(/^0+(?=\d)/, '').length > MAX_INTEGER_DIGITS) {
    return { error: 'That amount is too large.' }
  }
  const value = Number(digits)
  if (!Number.isFinite(value)) return { error: 'Enter a dollar amount, e.g. 1000 or $1,000.50.' }
  if (value <= 0) return { error: 'Max bid must be greater than $0. Leave it empty to clear.' }
  return { value: Math.round(value * 100) / 100 }
}

/** A stored amount → positive finite number, else null. */
export function toMaxBidAmount(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** "$1,000" / "$750.50"; null when there is no amount. */
export function formatMaxBid(value) {
  const n = toMaxBidAmount(value)
  if (n == null) return null
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n)
}

/** Value to prefill the edit input with ("1000" / "750.50"). */
export function maxBidInputValue(value) {
  const n = toMaxBidAmount(value)
  if (n == null) return ''
  return Number.isInteger(n) ? String(n) : n.toFixed(2)
}

/**
 * Stable DB key for a want-list lot: its canonical lot URL (same rules as the
 * auction watchlist). Falls back to the trimmed URL for hosts parseLotUrl
 * doesn't know; null when the lot has no usable https URL.
 */
export function wantLotKey(lot) {
  const parsed = parseLotUrl(lot?.url)
  if (parsed.canonicalUrl) return parsed.canonicalUrl
  const raw = typeof lot?.url === 'string' ? lot.url.trim() : ''
  return /^https:\/\/[^/\s]+\/\S*$/.test(raw) ? raw : null
}

/**
 * Resolve the Max Bid shown for each lot. Only DB rows are ever used; the
 * static lot objects contribute nothing but their URL (for the key).
 *
 *   status 'ready'  → DB rows are authoritative. A lot without a row, or with
 *                     a row whose max_bid is NULL (cleared), has no max bid.
 *   anything else   → ('loading' | 'error') no amount for any lot, source
 *                     'unavailable'. Nothing is shown and nothing is editable.
 *
 * Returns Map(lot.id → { key, amount, source: 'saved' | 'none' | 'unavailable', row }).
 */
export function resolveMaxBids(lots, { status, rows }) {
  const out = new Map()
  for (const lot of lots) {
    const key = wantLotKey(lot)
    if (status !== 'ready') {
      out.set(lot.id, { key, amount: null, source: 'unavailable', row: null })
      continue
    }
    const row = key ? rows?.get(key) : undefined
    const amount = toMaxBidAmount(row?.max_bid)
    out.set(lot.id, { key, amount, source: amount != null ? 'saved' : 'none', row: row ?? null })
  }
  return out
}

/** Supabase/PostgREST error → user-facing text, flagging a missing table. */
export function describeMaxBidError(error) {
  if (!error) return null
  const msg = error.message ?? ''
  if (error.code === '42P01' || error.code === 'PGRST205' || /could not find the table|does not exist/i.test(msg)) {
    return 'The max-bid table isn’t set up yet (migration 0043 hasn’t been applied).'
  }
  if (error.code === '42501' || /jwt|permission/i.test(msg)) {
    return 'Not authorized. Your session may have expired, so sign in again.'
  }
  if (error.code === '23514') return 'The database rejected that amount. It must be greater than $0.'
  return msg || 'Something went wrong.'
}
