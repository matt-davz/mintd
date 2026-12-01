-- ============================================================
-- 0043_want_list_max_bids.sql
-- Private, admin-only "Max Bid" planning limits for want-list lots.
--
-- The want list itself is static (src/data/wantlist.json, bundled into the
-- public JS), so the max bids can't live there: they must stay private and
-- sync between admins (Zane enters them, Matthew reads them later).
--
-- Key: `lot_key` is the canonical lot URL produced by parseLotUrl() in
-- src/lib/auctionWatchlist.js (e.g. https://bid.hugginsandscott.com/lots/20934).
-- It is stable across want-list regenerations, unlike row order.
--
-- A max bid is a planning limit only. It is never sent to an auction house
-- and is not a bid that has been placed.
--
-- These values must NEVER be written to src/data/wantlist.json or any other
-- client-bundled file: this table is their only home.
--
-- Clearing: the admin UI never deletes rows. Clearing a max bid upserts
-- max_bid = NULL and keeps the lot_key row, so the seed below (ON CONFLICT
-- DO NOTHING) can never resurrect a cleared value on a re-run. There is no
-- DELETE grant or policy for `authenticated`.
--
-- Privacy:
--   * RLS: only `authenticated` (Clerk JWT via third-party auth) and
--     `service_role` have policies. No anon policy.
--   * Table privileges are revoked from anon (and PUBLIC) as defence in depth.
--   * Not joined into item_gallery or any other public view. Do not add it
--     to one.
--
-- Idempotent: safe to re-run. The seed uses ON CONFLICT DO NOTHING, and a
-- cleared value is a NULL row (not a missing row), so a re-run never
-- overwrites or resurrects a value edited or cleared in the admin UI.
-- ============================================================

create table if not exists public.want_list_max_bids (
  lot_key    text          primary key,
  max_bid    numeric(12,2),
  created_at timestamptz   not null default now(),
  updated_at timestamptz   not null default now(),
  updated_by text,
  constraint want_list_max_bids_lot_key_check
    check (lot_key ~ '^https://[^/\s]+/\S*$' and char_length(lot_key) <= 1000),
  constraint want_list_max_bids_positive_check
    check (max_bid is null or max_bid > 0)
);

-- Bring forward an earlier draft of this table (NOT NULL, max_bid > 0).
alter table public.want_list_max_bids alter column max_bid drop not null;
alter table public.want_list_max_bids drop constraint if exists want_list_max_bids_positive_check;
alter table public.want_list_max_bids add constraint want_list_max_bids_positive_check
  check (max_bid is null or max_bid > 0);

comment on table public.want_list_max_bids is
  'PRIVATE admin-only max-bid planning limits (USD) for want-list lots, keyed by canonical lot URL. Not a placed bid. Authenticated + service_role only; never exposed publicly.';
comment on column public.want_list_max_bids.lot_key is
  'Canonical lot URL (parseLotUrl().canonicalUrl in src/lib/auctionWatchlist.js).';
comment on column public.want_list_max_bids.max_bid is
  'Maximum the collector plans to pay, USD, > 0, two decimal places. NULL = cleared in the admin UI (row kept so the seed never resurrects it). Planning limit only.';
comment on column public.want_list_max_bids.updated_by is
  'Clerk user id (JWT sub) of the last writer; NULL for seeded rows.';

drop trigger if exists want_list_max_bids_updated_at on public.want_list_max_bids;
create trigger want_list_max_bids_updated_at
  before update on public.want_list_max_bids
  for each row execute function public.set_updated_at();

-- Stamp the writer from the JWT on every insert/update (NULL when there is no
-- JWT, e.g. this migration's seed). Not client-settable.
create or replace function public.want_list_max_bids_set_updated_by()
returns trigger
language plpgsql
as $$
begin
  new.updated_by := auth.jwt() ->> 'sub';
  return new;
end;
$$;

drop trigger if exists want_list_max_bids_updated_by on public.want_list_max_bids;
create trigger want_list_max_bids_updated_by
  before insert or update on public.want_list_max_bids
  for each row execute function public.want_list_max_bids_set_updated_by();

-- ── Privileges + RLS ─────────────────────────────────────────────────────────

alter table public.want_list_max_bids enable row level security;

revoke all on public.want_list_max_bids from anon;
revoke all on public.want_list_max_bids from public;
revoke delete on public.want_list_max_bids from authenticated; -- no deletes: clearing writes NULL
grant select, insert, update on public.want_list_max_bids to authenticated;
grant all on public.want_list_max_bids to service_role;

drop policy if exists "authenticated_read_want_list_max_bids"   on public.want_list_max_bids;
drop policy if exists "authenticated_insert_want_list_max_bids" on public.want_list_max_bids;
drop policy if exists "authenticated_update_want_list_max_bids" on public.want_list_max_bids;
drop policy if exists "authenticated_delete_want_list_max_bids" on public.want_list_max_bids;
drop policy if exists "service_manage_want_list_max_bids"       on public.want_list_max_bids;

create policy "authenticated_read_want_list_max_bids" on public.want_list_max_bids
  for select to authenticated using (auth.role() = 'authenticated');
create policy "authenticated_insert_want_list_max_bids" on public.want_list_max_bids
  for insert to authenticated with check (auth.role() = 'authenticated');
create policy "authenticated_update_want_list_max_bids" on public.want_list_max_bids
  for update to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "service_manage_want_list_max_bids" on public.want_list_max_bids
  for all to service_role using (true) with check (true);

-- ── Seed: Zane's initial max bids (Huggins & Scott Fall 2026) ────────────────
-- Private: these amounts live only here and in the table, never in any
-- client-bundled file (checked by scripts/check-want-list-max-bids.mjs).
-- ON CONFLICT DO NOTHING: an edited or cleared (NULL) row is left untouched.

insert into public.want_list_max_bids (lot_key, max_bid) values
  ('https://bid.hugginsandscott.com/lots/20934', 1000.00), -- 1956 WS Game 6 stub, Jackie Robinson walk-off (lot 1419)
  ('https://bid.hugginsandscott.com/lots/21486',  750.00), -- 1960 WS Game 1 stub, Clemente debut (lot 1446)
  ('https://bid.hugginsandscott.com/lots/19879',  500.00)  -- 1963 WS Game 2 full ticket (lot 1473)
on conflict (lot_key) do nothing;
