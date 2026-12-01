import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { Badge } from '../watchlist/styles'

// Per-lot same-game status: game(s) identified from the title, owned tickets
// to the same game, and other purchase lots for the same game. Never says
// "not owned" unless the owned-ticket lookup succeeded.

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  white-space: normal;
  font-family: var(--font-body);
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--color-on-surface-variant);
`

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
`

const Games = styled.span`
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--color-on-surface);
`

const Muted = styled.span` color: var(--color-outline); `

const List = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: var(--space-4);
  list-style: disc;

  a {
    color: var(--color-primary);
    text-decoration: underline;
    text-underline-offset: 2px;
    word-break: break-word;
  }
  a:hover { color: var(--color-on-surface); }
`

const SOURCE_LABEL = { want: 'Want list', watch: 'Watchlist' }

function Icon({ name }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{name}</span>
}

// isSold: true = sold, false = in collection, null = sale status unknown.
const saleLabel = isSold => (isSold === true ? ' · sold' : isSold === false ? '' : ' · in collection, sale status unknown')

function OwnedItems({ games }) {
  const rows = games.flatMap(g => g.owned.map(link => ({ g, link })))
  return (
    <List aria-label="Owned tickets to the same game">
      {rows.map(({ g, link }) => (
        <li key={`${g.label}:${link.itemId}`}>
          <Link to={`/admin/dashboard?item=${encodeURIComponent(link.itemId)}`}>{link.title}</Link>
          <Muted>
            {' '}· {g.label}{link.source === 'sheet' ? ' · ticket sheet' : ''}
            {!link.isVisible ? ' · hidden' : ''}{saleLabel(link.isSold)}
          </Muted>
        </li>
      ))}
    </List>
  )
}

function LotLinks({ items, label }) {
  return (
    <List aria-label={label}>
      {items.map(({ lot, games }) => (
        <li key={lot.uid}>
          <Muted>{SOURCE_LABEL[lot.source]}: </Muted>
          {lot.url
            ? <a href={lot.url} target="_blank" rel="noopener noreferrer">{lot.title || 'Untitled lot'}</a>
            : <span>{lot.title || 'Untitled lot'}</span>}
          {games && <Muted> · {games.join(' + ')}</Muted>}
        </li>
      ))}
    </List>
  )
}

const OWNERSHIP_BADGE = {
  owned: <Badge $tone="error"><Icon name="warning" />Already own a ticket to this game</Badge>,
  owned_sale_unknown: <Badge $tone="error"><Icon name="warning" />Ticket to this game is in the collection — may already own it (sale status unknown)</Badge>,
  sold_only: <Badge $tone="muted">Owned ticket to this game was sold</Badge>,
  none_found: <Badge $tone="muted">No owned ticket on record</Badge>,
  loading: <Badge $tone="muted">Checking owned tickets…</Badge>,
  error: <Badge $tone="error"><Icon name="error" />Ownership unknown — lookup failed</Badge>,
}

const OWNED_LIST_STATES = new Set(['owned', 'owned_sale_unknown', 'sold_only'])

/** @param {{ entry: object|undefined }} props  entry from buildSameGameReport().entries */
export function SameGameLotStatus({ entry }) {
  if (!entry) return null
  const { parse, games, ownership, sameGameLots, sameLot } = entry

  if (parse.kind === 'review') {
    return (
      <Wrap role="group" aria-label="Same-game check">
        <Row><Badge $tone="warn"><Icon name="help" />Needs review</Badge></Row>
        <Muted>{parse.reason}. Game not identified from the title, so ownership and duplicates aren’t checked.</Muted>
      </Wrap>
    )
  }

  return (
    <Wrap role="group" aria-label="Same-game check">
      <Games>{games.map(g => g.label).join(' + ')}{parse.withProgram ? ' · ticket + program' : ''}</Games>
      <Row>{OWNERSHIP_BADGE[ownership]}</Row>
      {OWNED_LIST_STATES.has(ownership) && <OwnedItems games={games} />}
      {sameGameLots.length > 0 && (
        <>
          <Row>
            <Badge $tone="warn"><Icon name="content_copy" />{sameGameLots.length} same-game lot{sameGameLots.length === 1 ? '' : 's'}</Badge>
          </Row>
          <LotLinks items={sameGameLots} label="Other lots for the same game" />
        </>
      )}
      {sameLot.length > 0 && (
        <Muted>
          Same lot also on the {[...new Set(sameLot.map(l => SOURCE_LABEL[l.source].toLowerCase()))].join(' and ')} (not a duplicate).
        </Muted>
      )}
    </Wrap>
  )
}
