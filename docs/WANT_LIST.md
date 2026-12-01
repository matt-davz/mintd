# Want List (`/admin/want-list`)

Admin-only page with three parts:

1. **Want List table**: the read-only purchase want list from `src/data/wantlist.json`, plus an editable **Max Bid** column (described below).
2. **Same-game tickets** check: see `docs/AUCTION_WATCHLIST.md`.
3. **Price Comps**: see `docs/PRICE_COMPS.md`.

`wantlist.json` is bundled into the static JS, so anyone can read it. Never put private data there. **In particular, max bids must never appear in `wantlist.json` or any other client-bundled file (source, JSON, `public/`), not even as an initial or fallback value.** They live only in the private table below and in the private migration seed. `scripts/check-want-list-max-bids.mjs` fails if one leaks into `src/`, `public/`, `index.html` or a built `dist/`.

## Max Bid

Zane enters the most he plans to pay for each lot, and Matthew (or any admin) can see it later. **A max bid is a planning limit only. It is not a bid placed with the auction house.** The page shows this hint above the table.

### Storage

- Table `public.want_list_max_bids` (migration `0043_want_list_max_bids.sql`). Columns: `lot_key` (PK), `max_bid numeric(12,2)` (USD, nullable, CHECK `max_bid IS NULL OR max_bid > 0`; `NULL` means cleared), `created_at`, `updated_at`, `updated_by` (Clerk user id stamped from the JWT by trigger).
- `lot_key` is the canonical lot URL, built by `wantLotKey(lot)` from `parseLotUrl(lot.url).canonicalUrl`, with the same rules as the auction watchlist. For example, Leland's `.aspx` links and Heritage tracking query strings normalise away. It stays the same when `wantlist.json` is regenerated, as long as the lot URL does.
- Privacy works the same way as the other private admin tables. RLS policies exist only for `authenticated` (Clerk JWT: SELECT, INSERT, UPDATE; no DELETE) and `service_role`. Privileges are revoked from anon/PUBLIC. The table isn't part of any public view, and it isn't an `items` column, so `item_gallery` and the public item pages are unchanged.
- The browser reads and writes the table only through `useSupabaseClient()`, in `src/hooks/useWantListMaxBids.js`. Saving upserts on `lot_key`. Clearing (an empty input) upserts `max_bid = NULL` and keeps the row; rows are never deleted. Writes are last-write-wins. The cell shows a new value only after the database confirms the write.

### What the page shows (`resolveMaxBids` in `src/lib/wantListMaxBids.js`)

Only DB rows are ever used. The static lots contribute nothing but their URL (for the key).

| Table state | Shown | Editable |
|---|---|---|
| Loading | No amounts ("—", "Not loaded"), with a loading note above the table | No |
| Loaded (`ready`) | DB rows only. A lot with no row, or a row with `max_bid = NULL` (cleared), shows "—" | Yes |
| Error (including migration not applied) | No amounts, with an explicit error banner ("Max bids are unavailable… editing is disabled… nothing has been saved or changed") and Retry | No |

### Input rules (`parseMaxBidInput`)

- Accepts `1000`, `$1,000`, `750.5`, and `750.50`: positive, finite USD, at most two decimal places, up to `9,999,999,999.99`.
- Rejects `0`, negatives, `1e3`, malformed thousands separators, and three or more decimals, each with an inline message.
- An empty input clears the max bid.
- A failed save keeps the draft open and shows "Not saved: …".

The column is sortable. Lots with no max bid always sort last.

### Seed

Migration 0043 seeds Zane's initial values. The migration is the only place they exist outside the database.

| want-list id | Lot (Huggins & Scott Fall 2026) | Max Bid |
|---|---|---|
| 20934 | 1419, 1956 World Series Game 6 ticket stub, Jackie Robinson walk-off | $1,000 |
| 21486 | 1446, 1960 World Series Game 1 ticket stub, Clemente debut | $750 |
| 19879 | 1473, 1963 World Series Game 2 full ticket | $500 |

The seed uses `ON CONFLICT (lot_key) DO NOTHING`. Because clearing keeps the row (with `max_bid = NULL`) instead of deleting it, re-running the migration never overwrites an edited value and never resurrects a cleared one. Re-running also upgrades an earlier draft of the table (drops `NOT NULL`, replaces the CHECK, revokes DELETE from `authenticated`).

### Files

| Concern | File |
|---|---|
| Migration (table, RLS, seed) | `supabase/migrations/0043_want_list_max_bids.sql` |
| Helpers (validation, lot key, mapping, error text) | `src/lib/wantListMaxBids.js` |
| Data hook | `src/hooks/useWantListMaxBids.js` |
| UI | `src/components/admin/wantList/MaxBidCell.jsx`, `MaxBidNotice.jsx` |
| Page | `src/pages/admin/WantList.jsx` |
| Checks | `node scripts/check-want-list-max-bids.mjs` |
