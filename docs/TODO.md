# mintd — Build Todo

## 1. Project Setup
- [x] Convert project from default Vite template to actual app structure (clean `src/`, add folders)
- [x] Install dependencies: `react-router-dom`, `@supabase/supabase-js`, `@clerk/clerk-react`
- [x] Set up `.env.local` with all required env vars
- [x] Configure `src/lib/supabase.js` (anon key client)
- [x] Configure `src/lib/cloudinary.js` (helpers)
- [x] Set up React Router in `src/main.jsx` with public + admin route structure

## 2. Database (Supabase)
- [x] Create tables: `items`, `signatories`, `certifications`, `population_snapshots`, `tags`, `item_tags`, `sets`, `images`
- [x] Create views: `item_gallery` (renamed from `item_cards`), `latest_population`
- [x] Configure RLS on all tables
- [x] Seed pre-defined tags (item type, attribute, era tags)
- [x] Admin write policies (migration `0003`)
- [x] Item type system — `item_type` enum on `items`, `game_context` table, 11 `item_*` detail tables (migrations `0004`–`0012`)

## 3. Auth (Clerk)
- [x] Add Clerk provider to `main.jsx`
- [x] Build `<AdminGuard>` component — redirects to Clerk login if not signed in
- [x] Wrap all `/admin/*` routes with `<AdminGuard>`
- [ ] Configure `src/lib/supabase-admin.js` (service role client — admin Edge Functions only)

## 4. Supabase Connection Test
- [x] Add real values to `.env.local`
- [x] Verify data returns correctly in the browser
- [x] Remove the test page once confirmed working

## 5. Public Site

### Gallery (`/`)
- [x] `useItems` hook — queries `item_gallery` view
- [x] `<FilterBar>` — item type pill filters (from `ITEM_TYPES` config) + search input
- [x] `<ItemCard>` — image, for-sale badge, grade badge, title, featured signer with multi-signer "+N others" rule, cert ID
- [x] `<Gallery>` page — hero heading, filter bar, responsive 1-2-3-4 col grid, pagination, page size selector (16/32/64), scroll-to-top on page change
- [x] Gallery filter/search/sort/page/size state persisted in URL search params (`q`, `types`, `teams`, `certServices`, `grades`, `sort`, `page`, `size`) — Back after item detail restores exact gallery state
- [x] Grade Type + Grade advanced search filters (dynamic pills, cross-service grade bucketing via `gradeBucket()`)
- [x] Collapsible pill sections in Advanced Search accordion (Item Type, Teams, Grade Type, Grade) — collapsed single-row preview with expand caret

### Item Detail (`/item/:id`)
- [x] `useItem` hook — fetches single item with signatories, certs, images, type detail, game context
- [x] `<ItemDetail>` page — full item view, PSA population table, signatory list. Scroll-to-top on load. Cert IDs link to verification URL when `cert_link` exists.
- [x] PSA population display — Higher / Same / Lower table, monospace numbers
- [x] Image column — single image shows plain (no carousel); multiple images use carousel with thumbs. Fullscreen lightbox on click.
- [x] Type-specific detail display — `components/itemDetail/` with per-type display components + game context
- [x] **Item viewer modal on Museum/Timeline** — clicking a timeline card opens a read-only modal overlay instead of navigating to `/item/:id`. Glass card design (image left, details right on desktop; stacked on mobile). Shows grade/pop/cert stats, signatories, type details, description, series tickets accordion. "View Full Details" button links to full page. Close via X / Escape / click-outside. Body scroll lock. Keyboard accessible.
- [x] **Yankees WS Ticket Quest — pyramid redesign** — rebuilt as 3-tier pyramid: top = overall progress bar (games owned / total games + %), middle = proportional mini-bars per series year, bottom = individual game slots grouped per series year, wrapping across rows (no scrolling), with a Have / Missing detail panel per year on hover, focus, or tap. Now tracks individual games via `series_game_number` instead of binary series ownership. Tooltips on hover.
- [x] **WS Ticket Quest — By Game readability** — "By Game" year groups now wrap across rows (no horizontal scroll); each year is a button that opens a Have / Missing panel of World Series game numbers on hover, keyboard focus, or tap (Esc / outside tap closes; portalled + viewport-clamped so card edges never clip it). Font sizes bumped across the card. Component: `src/components/admin/WsGameSlotsByYear.jsx`.
- [x] **WS Ticket Quest — By Game ticket pictures** — each year now opens a large, scrollable, viewport-clamped panel showing every owned game with its linked ticket / ticket-sheet items (primary image, game number, title; multiple items per game; no-image and lookup-failure fallbacks) plus a Missing games section. Have/Missing still comes only from the ticket links. Gallery items are reused; linked items not in `item_gallery` are fetched via the Clerk-authenticated client (`useWsQuestItems`). Hover opens with a pointer bridge into the panel; click/tap pins; Esc, close button, outside click dismiss; Tab moves into the panel. Clicking an item opens `ItemViewerModal`.
- [ ] Verify `item_gallery` cert data works correctly with edge cases (0 certs, multiple certs)

### Contact (`/contact`)
- [x] `<Contact>` page — simple form (name, email, phone, message)
- [ ] Decide and implement submission method (Supabase insert + Edge Function email, or Formspree)
- [ ] Replace placeholder email + phone with real client details

## 6. Admin Panel

### Dashboard (`/admin/dashboard`) — Overview
- [x] `<AdminLayout>` — sidebar nav + sticky top bar with "Add New Asset" button (opens create modal)
- [x] Stats cards — total item count, total acquisition cost
- [ ] Rebuild inventory feed into a full item grid — shows ALL items with photo + minimal info
- [ ] Search bar + type filter to narrow the grid

### Item List (`/admin/items`) — Table View
- [x] `<ItemList>` page — raw data table, sortable columns, search bar
- [x] **Raw Export** + **Catalog Export** CSV buttons

### Item Viewer / Editor / Creator — unified modal
- [x] `<ItemViewerModal>` — single modal component for view, edit, and create:
  - **View mode** (`itemId` set): read-only display of all item data, certs, sigs, images, type details, game context. Edit button toggles to edit mode.
  - **Edit mode** (`itemId` set, edit toggled): inline editing of all fields, reconciles certs/sigs/images on save. Saves type detail + game context rows.
  - **Create mode** (`itemId={null}`): blank form, starts in edit state, INSERT on save. Opened from "Add New Asset" button in AdminLayout.
- [x] Item type selector — selecting a type shows type-specific fields + game context (where applicable)
- [x] `<CertForm>` — add/edit/delete certifications
- [x] `<SignatoryForm>` — add/edit/delete signatories
- [x] `<ImageUploader>` — upload, delete, set primary
- [x] `<GameContextFields>` — shared game context sub-form (8 item types)
- [x] 11 type-specific field components in `components/admin/itemTypes/`
- [x] **MLB game autofill** — inline lookup toolbar in game context section (by date, matchup, or World Series game #). Calls MLB Stats API, populates all game context fields on click.
- [ ] **URL auto-fill on new item** — paste reference link to scrape + pre-fill form fields (TBD)

### Tags & Categories
- [ ] **Missing cert IDs** — audit items with no `cert_id`; add flag/filter in Table View
- [ ] **Tag UI** — add tag selection pills/checkboxes in the modal editor
- [ ] **Tag display in Table View** — show tags column in `<ItemList>`

### Gallery Order (`/admin/gallery-order`)
- [x] `<GalleryOrder>` page — drag-and-drop curation of public gallery order
- [x] `item_order` table — stores pinned item positions (`item_id` PK, `display_order` integer), cascades on delete
- [x] `useItems` updated — fetches `item_order` in parallel, merges pinned items to front of gallery in `display_order ASC` sequence
- [x] `<ItemViewerModal>` Meta section shows read-only "Gallery Position" field (`#N` or "Not pinned")

### PSA Sync (`/admin/psa-sync`)
- [x] `<PsaSync>` page — manual refresh trigger, progress bar, rate-limit handling
- [x] `supabase/functions/psa-sync` — deployed Edge Function
- [ ] PSA/DNA autograph cert population — map `DNACert` pop fields correctly
- [ ] Configure `pg_cron` to call `psa-sync` weekly (Mondays 9am UTC)
- [x] **Rarity badges** — replaced pop-derived "1/1 FINEST" with two independent admin-curated flags (`is_one_of_one`, `is_finest`) on `items`. Badges rendered by `RarityBadge` via `isOneOfOne` / `isFinest` props. Toggled per item in admin modal Meta section. 17 items seeded from pop data on launch.

### Auction Watchlist (`/admin/auction-watchlist`)
- [x] `auction_watchlist_lots` table + RLS + seed (migration `0039`)
- [x] `<AuctionWatchlist>` page — grouped by auction, countdowns, stale/manual flags, add/remove, house filter + search
- [x] `supabase/functions/auction-watchlist-refresh` — REA + Huggins & Scott live refresh
- [x] Grey Flannel + Heritage live refresh via Firecrawl (hourly cap, lot-identity check, opening bid for no-bid lots); parser checks in `scripts/check-watchlist-parsers.mjs`
- [x] Love of the Game Auctions live refresh via Firecrawl (shared CreateAuction parser with Grey Flannel; `$0.00` with 0 bids → "No bids yet"); Zane's lots 17 + 41 added to the `0039` seed (26 lots)
- [x] Leland's live refresh via Firecrawl (shared CreateAuction parser; `auction.lelands.com`, `.aspx` and no-extension links canonicalised; current bid below starting bid refused); Zane's lot 4 / item 138859 added to the `0039` seed (27 lots)
- [x] Zane's Leland's lots 636 / item 138815 (1934 Tour of Japan teams photo, PSA Type I) and 663 / item 138843 (1934 Gehrig Christmas card from Japan) added to the `0039` seed (29 lots)
- [x] Zane's Leland's lots 1017 / item 139178 (1941 World Series Game 4 Mickey Owen dropped third strike ticket stub, PSA VG-EX 4) and 1061 / item 139176 (9/21/90 Griffey Jr. robs Griffey Sr. ticket stub, PSA NM 7) added to the `0039` seed (31 lots)
- [x] Missing-ticket opportunities panel: live WS Ticket Tracker "Don't Have" games × watchlist lot titles (`ws-ticket-tracker` Edge Function, `src/lib/wsTicketOpportunities.js`, checks in `scripts/check-ws-ticket-matcher.mjs`)
- [ ] Deploy `ws-ticket-tracker --no-verify-jwt` and set the `GOOGLE_SERVICE_ACCOUNT` Edge secret (Matt; see `docs/AUCTION_WATCHLIST.md`)
- [ ] Apply migration `0039` and deploy `auction-watchlist-refresh --no-verify-jwt` (see `docs/AUCTION_WATCHLIST.md`)
- [ ] After Matt's review: `supabase secrets set FIRECRAWL_API_KEY=…` from the existing secrets store (optional; Grey Flannel/Love of the Game/Leland's/Heritage stay manual without it)
- [ ] Confirm Clerk → Supabase third-party auth / `supabase` JWT template works for `useSupabaseClient`

### Want List — Price Comps (`/admin/want-list`)
- [x] `auction_price_comps` table + RLS (authenticated/service_role only) + seed of two pending Leland's comps for the owned 1949 Bowman #224 Paige (migration `0041`)
- [x] `<PriceCompsSection>` below the Want List table — pending vs verified, add comp, record/correct verified result with price basis + source (see `docs/PRICE_COMPS.md`)
- [ ] Apply migration `0041`
- [x] Private **Max Bid** column (`want_list_max_bids`, migration `0043`; seeded $1,000 / $750 / $500 for H&S lots 20934 / 21486 / 19879; see `docs/WANT_LIST.md`)
- [ ] Apply migration `0043`
- [ ] After Leland's 2026 Fall Classic results post (scheduled initial close 2026-12-06 03:00 UTC, extended bidding possible): record the verified final prices for lots 119 + 120

## 7. Deployment
- [ ] Connect repo to Netlify
- [ ] Set env vars in Netlify dashboard (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY, VITE_CLERK_PUBLISHABLE_KEY, VITE_CLOUDINARY_CLOUD_NAME, VITE_CLOUDINARY_UPLOAD_PRESET — required after .env was removed from git)
- [ ] Configure Netlify redirects for SPA routing (`/* → /index.html`)
- [ ] Set Supabase Edge Function secrets
