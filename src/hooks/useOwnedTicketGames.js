import { useCallback, useEffect, useState } from 'react'
import { useSupabaseClient } from './useSupabaseClient'
import { fetchOwnedTicketGames } from '../lib/sameGameTickets'

/**
 * Admin only: every owned ticket / non-phantom ticket-sheet game (hidden
 * items included) as game-key links, via the Clerk-JWT Supabase client.
 * status: 'loading' | 'ready' | 'error' — callers must not claim "not owned"
 * unless status is 'ready'.
 * saleStatus: 'known' | 'unsupported' (no items.is_sold column yet) |
 * 'unavailable' (sale lookup failed) | null — when not 'known', links carry
 * isSold: null and must be worded as "sale status unknown", never as sold.
 */
const EMPTY = { status: 'loading', links: [], error: null, saleStatus: null, saleError: null }

export function useOwnedTicketGames() {
  const supabase = useSupabaseClient()
  const [state, setState] = useState(EMPTY)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchOwnedTicketGames(supabase)
      .then(({ links, error, saleStatus, saleError }) => {
        if (cancelled) return
        if (error) {
          console.error('Failed to load owned ticket games', error)
          setState({ ...EMPTY, status: 'error', error: error.message || 'Owned tickets could not be loaded.' })
        } else {
          if (saleError) console.warn('Owned ticket sale status unavailable', saleError)
          setState({
            status: 'ready',
            links,
            error: null,
            saleStatus,
            saleError: saleError ? (saleError.message || 'Sale status could not be loaded.') : null,
          })
        }
      })
      .catch(err => {
        if (!cancelled) setState({ ...EMPTY, status: 'error', error: err?.message || 'Owned tickets could not be loaded.' })
      })
    return () => { cancelled = true }
  }, [supabase, reloadKey])

  const reload = useCallback(() => {
    setState(s => ({ ...s, status: 'loading', error: null }))
    setReloadKey(k => k + 1)
  }, [])

  return { ...state, reload }
}
