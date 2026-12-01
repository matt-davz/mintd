import styled from 'styled-components'
import { MAX_BID_HINT } from '../../../lib/wantListMaxBids'
import { ErrorBanner } from '../FormFields'
import { GhostBtn, Hint } from '../watchlist/styles'

// Max Bid status line above the want-list table: the planning-limit hint, plus
// the loading / unavailable state of the private want_list_max_bids table.

const Box = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
`

const ErrorRow = styled(ErrorBanner)`
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;

  > span { flex: 1 1 20rem; line-height: 1.5; }
`

export function MaxBidNotice({ status, error, onRetry }) {
  return (
    <Box>
      <Hint>
        <strong>{MAX_BID_HINT}</strong>
        {status === 'ready' && ' Saved values are private and shared with every admin.'}
        {status === 'loading' && ' Loading max bids from the private table… no amounts are shown and editing is off until they load.'}
      </Hint>
      {status === 'error' && (
        <ErrorRow role="alert">
          <span>
            Max bids are unavailable: {error} No max-bid amounts are shown and editing is disabled until the private
            table loads. Nothing has been saved or changed.
          </span>
          <GhostBtn type="button" onClick={onRetry}>Retry</GhostBtn>
        </ErrorRow>
      )}
    </Box>
  )
}
