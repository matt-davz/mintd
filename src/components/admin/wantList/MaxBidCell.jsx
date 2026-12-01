import { useState } from 'react'
import styled from 'styled-components'
import { formatMaxBid, maxBidInputValue, parseMaxBidInput } from '../../../lib/wantListMaxBids'
import { IconBtn } from '../watchlist/styles'

// One Max Bid table cell. Amounts come only from the private table. While it
// is loading or unavailable (`entry.source === 'unavailable'`, `editable`
// false) the cell shows no amount and can't be edited. Local state changes
// only after `onSave` resolves, so an unsaved value is never shown as saved.

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 9rem;
`

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-1);
`

const Amount = styled.span`
  font-size: 1.125rem;
  line-height: 1.2;
  white-space: nowrap;
  color: var(--color-secondary);
`

const Input = styled.input`
  width: 7.5rem;
  height: 2rem;
  padding: 0 var(--space-2);
  background-color: var(--color-surface-high);
  border: 1px solid ${({ $invalid }) => ($invalid ? 'rgba(255, 180, 171, 0.6)' : 'rgba(140, 144, 159, 0.3)')};
  border-radius: var(--radius-md);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  color: var(--color-on-surface);

  &:focus { outline: none; border-color: rgba(173, 198, 255, 0.6); }
  &:disabled { opacity: 0.6; }
`

const Small = styled.span`
  font-size: 0.625rem;
  white-space: normal;
  color: ${({ $error }) => ($error ? '#ffb4ab' : 'var(--color-outline)')};
`

const SmallBtn = styled(IconBtn)`
  width: 1.75rem;
  height: 1.75rem;
  .material-symbols-outlined { font-size: 1rem; }
`

function formatUpdated(iso) {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
}

export function MaxBidCell({ entry, editable, onSave, title }) {
  const [draft, setDraft] = useState(null) // null = not editing
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const display = formatMaxBid(entry?.amount)
  const unavailable = entry?.source === 'unavailable'
  const updated = formatUpdated(entry?.row?.updated_at)
  const label = `Max bid for ${title}`

  const startEdit = () => {
    if (!editable) return
    setDraft(maxBidInputValue(entry?.amount))
    setError(null)
  }
  const cancel = () => {
    setDraft(null)
    setError(null)
  }

  const submit = async (event) => {
    event?.preventDefault()
    const parsed = parseMaxBidInput(draft)
    if (parsed.error) {
      setError(parsed.error)
      return
    }
    if (parsed.value === (entry?.amount ?? null)) {
      cancel()
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave(entry.key, parsed.value)
      setDraft(null)
    } catch (e) {
      setError(`Not saved: ${e.message}`)
    } finally {
      setSaving(false)
    }
  }

  if (draft !== null && editable) {
    return (
      <Wrap as="form" onSubmit={submit} noValidate>
        <Row>
          <Input
            autoFocus
            inputMode="decimal"
            placeholder="$ USD"
            aria-label={label}
            aria-invalid={!!error}
            $invalid={!!error}
            value={draft}
            disabled={saving}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') cancel() }}
          />
          <SmallBtn type="submit" disabled={saving} title="Save max bid" aria-label="Save max bid">
            <span className="material-symbols-outlined" aria-hidden="true">check</span>
          </SmallBtn>
          <SmallBtn type="button" disabled={saving} onClick={cancel} title="Cancel" aria-label="Cancel editing">
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </SmallBtn>
        </Row>
        {saving && <Small>Saving…</Small>}
        {error && <Small $error role="alert">{error}</Small>}
        {!saving && !error && <Small>Leave empty to clear.</Small>}
      </Wrap>
    )
  }

  return (
    <Wrap>
      <Row>
        {display && !unavailable
          ? <Amount title={updated ? `Saved ${updated}` : undefined}>{display}</Amount>
          : <span>—</span>}
        {editable && (
          <SmallBtn type="button" onClick={startEdit} title={display ? 'Edit max bid' : 'Set max bid'} aria-label={`Edit ${label}`}>
            <span className="material-symbols-outlined" aria-hidden="true">edit</span>
          </SmallBtn>
        )}
      </Row>
      {unavailable && <Small>Not loaded</Small>}
    </Wrap>
  )
}
