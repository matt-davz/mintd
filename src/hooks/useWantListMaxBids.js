import { useCallback, useEffect, useState } from 'react'
import { useSupabaseClient } from './useSupabaseClient'
import { describeMaxBidError } from '../lib/wantListMaxBids'

const TABLE = 'want_list_max_bids'
const COLUMNS = 'lot_key, max_bid, updated_at, updated_by'

const toMap = data => new Map((data ?? []).map(row => [row.lot_key, row]))

/**
 * Private want-list max bids (admin only). Uses the Clerk-authenticated
 * Supabase client: the table is RLS-locked to `authenticated` and is never
 * readable with the anon key.
 *
 * status: 'loading' | 'ready' | 'error'. Only 'ready' means the DB rows are
 * authoritative and edits are allowed. Writes are last-write-wins and only
 * update local state after the database confirms them. Rows are never
 * deleted: a cleared max bid is a row with max_bid = NULL.
 */
export function useWantListMaxBids() {
  const supabase = useSupabaseClient()
  const [rows, setRows] = useState(() => new Map())
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    supabase
      .from(TABLE)
      .select(COLUMNS)
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) {
          setError(describeMaxBidError(err))
          setStatus('error')
        } else {
          setRows(toMap(data))
          setError(null)
          setStatus('ready')
        }
      })
    return () => { cancelled = true }
  }, [supabase, reloadKey])

  const reload = useCallback(() => {
    setStatus('loading')
    setReloadKey(k => k + 1)
  }, [])

  /**
   * Save (amount > 0) or clear (amount null) one lot's max bid. Throws on
   * failure. Clearing upserts max_bid = NULL and keeps the row (never deletes),
   * so re-running the migration seed can't resurrect a cleared value.
   */
  const saveMaxBid = useCallback(async (lotKey, amount) => {
    if (!lotKey) throw new Error('This lot has no usable URL, so its max bid can’t be saved.')
    if (amount != null && !(Number.isFinite(amount) && amount > 0)) {
      throw new Error('Max bid must be greater than $0.')
    }
    const { data, error: err } = await supabase
      .from(TABLE)
      .upsert({ lot_key: lotKey, max_bid: amount ?? null }, { onConflict: 'lot_key' })
      .select(COLUMNS)
      .single()
    if (err) throw new Error(describeMaxBidError(err))
    if (!data) throw new Error('The database didn’t confirm the save. Reload and check the value.')
    setRows(prev => new Map(prev).set(lotKey, data))
    return data
  }, [supabase])

  return { rows, status, error, reload, saveMaxBid }
}
