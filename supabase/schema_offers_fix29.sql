-- ============================================================
-- fix29: SENT OFFERS + SHORT NOTICE ON A PROPERTY ("Rebook preview 35")
-- 1. sent_offers: every offer an agent (or the admin) sends by WhatsApp or e-mail,
--    so the site can remind them to follow up. Everyone sees ONLY their own offers.
-- 2. property_flags.notice: one short line the admin shows to agents
--    ("High in demand", "First right of refusal: 24 hours" …).
-- Run once in the Supabase SQL Editor — safe to re-run.
-- Until it is run, sent offers are kept in the browser only and notices stay off.
-- ============================================================

create table if not exists public.sent_offers (
  id            uuid primary key default gen_random_uuid(),
  created_by    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_name   text not null default '' check (length(client_name) <= 80),
  sent_to       text not null default '' check (length(sent_to) <= 120),
  via           text not null check (via in ('mail', 'wa')),
  property_ids  uuid[] not null check (cardinality(property_ids) between 1 and 50),
  date_from     date,
  date_to       date,
  guests        int check (guests is null or guests between 1 and 5000),
  country       text not null default '' check (length(country) <= 60),
  sent_on       date not null default current_date,
  followed_on   date,
  status        text not null default 'wait' check (status in ('wait', 'yes', 'no')),
  delegation_id uuid references public.delegations(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (date_to is null or date_from is null or date_to > date_from)
);
create index if not exists sent_offers_by_idx on public.sent_offers (created_by, created_at desc);
alter table public.sent_offers enable row level security;

drop policy if exists "own sent offers read" on public.sent_offers;
create policy "own sent offers read" on public.sent_offers
  for select to authenticated using (created_by = (select auth.uid()));

drop policy if exists "own sent offers add" on public.sent_offers;
create policy "own sent offers add" on public.sent_offers
  for insert to authenticated
  with check (created_by = (select auth.uid()) and ((select public.is_admin()) or (select public.is_active_agent())));

drop policy if exists "own sent offers change" on public.sent_offers;
create policy "own sent offers change" on public.sent_offers
  for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

drop policy if exists "own sent offers remove" on public.sent_offers;
create policy "own sent offers remove" on public.sent_offers
  for delete to authenticated using (created_by = (select auth.uid()));

revoke all on public.sent_offers from anon, public;
grant select, insert, update, delete on public.sent_offers to authenticated;

-- the notice sits next to status and "Rare find": agents read it, only the admin changes it (rules of fix24)
alter table public.property_flags add column if not exists notice text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'property_flags_notice_len') then
    alter table public.property_flags add constraint property_flags_notice_len check (notice is null or length(notice) <= 90);
  end if;
end $$;

notify pgrst, 'reload schema';
select 'fix29 applied' as status;
