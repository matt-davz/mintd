import styled from 'styled-components'
import { Badge, GhostBtn, Hint } from '../watchlist/styles'
import { SameGameLotStatus } from './SameGameLotStatus'

// Private same-game summary for one page's lots (`source`: 'want' | 'watch').
// Lists every warning regardless of the page's search / filters.

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-bottom: var(--space-8);
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  background-color: var(--color-surface-low);
  box-shadow: ${({ $warn }) => ($warn ? 'inset 3px 0 0 rgba(255, 180, 171, 0.7)' : 'none')};
`

const Header = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
`

const Eyebrow = styled.p`
  font-family: var(--font-mono);
  font-size: 0.625rem;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: var(--color-secondary);
  margin-bottom: var(--space-1);
`

const Title = styled.h2`
  font-family: var(--font-headline);
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-on-surface);
`

const Counts = styled.p`
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  letter-spacing: 0.05em;
  color: var(--color-on-surface-variant);
  strong { color: var(--color-on-surface); }
  .warn { color: #ffb4ab; }
`

const Alert = styled.p`
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background-color: rgba(147, 0, 10, 0.15);
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: #ffb4ab;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
`

const Warnings = styled.ul`
  display: grid;
  gap: var(--space-3);
  @media (min-width: 1024px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
`

const WarningCard = styled.li`
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--color-surface-high);
  min-width: 0;
`

const LotTitle = styled.a`
  font-family: var(--font-headline);
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-on-surface);
  word-break: break-word;
  &:hover { color: var(--color-primary); }
`

const Details = styled.details`
  font-size: 0.75rem;
  color: var(--color-on-surface-variant);
  summary { cursor: pointer; font-family: var(--font-mono); font-size: 0.6875rem; }
  ul { margin-top: var(--space-2); padding-left: var(--space-4); list-style: disc; display: grid; gap: 2px; }
  a { color: var(--color-primary); }
`

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function SameGamePanel({ report, source, owned, extraErrors = [], extraNotes = [] }) {
  const entries = [...report.entries.values()].filter(e => e.lot.source === source)
  const warnings = entries.filter(e => e.hasWarning)
  const review = entries.filter(e => e.parse.kind === 'review')
  const count = pred => entries.filter(pred).length
  const saleUnknownCount = count(e => e.ownership === 'owned_sale_unknown')
  const ownedCount = count(e => e.ownership === 'owned')
  const saleStatusMissing = owned.status === 'ready' && owned.saleStatus && owned.saleStatus !== 'known'

  return (
    <Section aria-labelledby={`same-game-${source}`} $warn={warnings.length > 0}>
      <Header>
        <div>
          <Eyebrow>Private · same-game ticket check</Eyebrow>
          <Title id={`same-game-${source}`}>Same-game tickets</Title>
        </div>
        {owned.status === 'ready' && <Badge $tone="blue">{plural(new Set(owned.links.map(l => l.itemId)).size, 'owned ticket item')} checked</Badge>}
        {owned.status === 'loading' && <Badge $tone="muted">Loading owned tickets…</Badge>}
      </Header>

      <Counts aria-live="polite">
        <strong>{entries.length}</strong> ticket lots · <strong>{count(e => e.parse.kind === 'identified')}</strong> game identified
        · <strong>{review.length}</strong> need review
        · <strong className={ownedCount ? 'warn' : undefined}>{ownedCount}</strong> already own the game (confirmed unsold)
        {saleUnknownCount > 0 && <> · <strong className="warn">{saleUnknownCount}</strong> with a ticket to the game in the collection, sale status unknown (may already own)</>}
        · <strong className={count(e => e.sameGameLots.length > 0) ? 'warn' : undefined}>{count(e => e.sameGameLots.length > 0)}</strong> with a same-game lot
        {owned.status === 'ready' && <> · <strong>{count(e => e.ownership === 'none_found')}</strong> no owned ticket on record</>}
      </Counts>

      {owned.status === 'error' && (
        <Alert role="alert">
          <span className="material-symbols-outlined" aria-hidden="true">error</span>
          Couldn’t load owned tickets: {owned.error}. Ownership is shown as unknown — no lot is marked “not owned”.
          <GhostBtn type="button" onClick={owned.reload}>Retry</GhostBtn>
        </Alert>
      )}
      {saleStatusMissing && (
        <Alert role="status">
          <span className="material-symbols-outlined" aria-hidden="true">warning</span>
          {owned.saleStatus === 'unsupported'
            ? 'Sale status isn’t available in this database yet (no items.is_sold column).'
            : `Couldn’t load sale status${owned.saleError ? `: ${owned.saleError}` : ''}.`}
          {' '}Matching owned tickets are treated as still in the collection — check whether any were sold.
          {owned.saleStatus === 'unavailable' && <GhostBtn type="button" onClick={owned.reload}>Retry</GhostBtn>}
        </Alert>
      )}
      {extraErrors.map(msg => <Alert key={msg} role="alert">{msg}</Alert>)}

      {warnings.length > 0 ? (
        <Warnings aria-label="Same-game warnings">
          {warnings.map(e => (
            <WarningCard key={e.lot.uid}>
              {e.lot.url
                ? <LotTitle href={e.lot.url} target="_blank" rel="noopener noreferrer">{e.lot.title}</LotTitle>
                : <LotTitle as="span">{e.lot.title}</LotTitle>}
              <SameGameLotStatus entry={e} />
            </WarningCard>
          ))}
        </Warnings>
      ) : (
        <Hint>
          {owned.status === 'ready'
            ? 'No identified ticket lot here is for a game you already own or matches another want-list / watchlist lot.'
            : 'No same-game lots found so far; ownership warnings appear once owned tickets load.'}
        </Hint>
      )}

      {review.length > 0 && (
        <Details>
          <summary>{plural(review.length, 'ticket lot needs', 'ticket lots need')} review (game not identifiable from title)</summary>
          <ul>
            {review.map(e => (
              <li key={e.lot.uid}>
                {e.lot.url ? <a href={e.lot.url} target="_blank" rel="noopener noreferrer">{e.lot.title}</a> : e.lot.title}
                {' '}— {e.parse.reason}
              </li>
            ))}
          </ul>
        </Details>
      )}

      {extraNotes.map(n => <Hint key={n}>{n}</Hint>)}
      <Hint>
        A game is identified only from an explicit MLB World Series year + “Game N” (several listed games allowed)
        or an exact calendar date in the lot title; date matches compare against the owned ticket’s game date, so a
        doubleheader counts as the same date. Collections, ranges, phantom/reprint tickets and other “World Series”
        events need review. Same-game lots are other lots for the game — identical lot URLs count as one lot.
      </Hint>
    </Section>
  )
}
