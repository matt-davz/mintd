import { useCallback, useEffect, useState } from 'react'
import { useSupabaseClient } from './useSupabaseClient'
import { fetchOwnedTicketGames } from '../lib/sameGameTickets'

/**
 * Admin only: every owned ticket / non-phantom ticket-sheet game (hidden
 * items included) as game-key links, via the Clerk-JWT Supabase client.
 * status: 'loading' | 'ready' | 'error' — callers must not claim "not owned"
 * unless status is 'ready'.
 */
export function useOwnedTicketGames() {
  const supabase = useSupabaseClient()
  const [state, setState] = useState({ status: 'loading', links: [], error: null })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchOwnedTicketGames(supabase)
      .then(({ links, error }) => {
        if (cancelled) return
        if (error) {
          console.error('Failed to load owned ticket games', error)
          setState({ status: 'error', links: [], error: error.message || 'Owned tickets could not be loaded.' })
        } else {
          setState({ status: 'ready', links, error: null })
        }
      })
      .catch(err => {
        if (!cancelled) setState({ status: 'error', links: [], error: err?.message || 'Owned tickets could not be loaded.' })
      })
    return () => { cancelled = true }
  }, [supabase, reloadKey])

  const reload = useCallback(() => {
    setState(s => ({ ...s, status: 'loading', error: null }))
    setReloadKey(k => k + 1)
  }, [])

  return { ...state, reload }
}
