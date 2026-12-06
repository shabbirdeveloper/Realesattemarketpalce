-- ============================================================
-- fix20: PROPERTY REPORTS
-- Anyone signed in (agent, vendor, admin) can report a problem on a
-- property (wrong photo, wrong price, wrong distance …).
-- Only the admin sees all reports and can change their status.
-- Run in Supabase SQL Editor.
-- ============================================================

create table if not exists public.property_reports (
  id             uuid primary key default gen_random_uuid(),
  property_id    uuid not null references public.properties(id) on delete cascade,
  reporter_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reporter_name  text,
  reporter_email text,
  reporter_role  text,
  message        text not null check (length(trim(message)) between 1 and 2000),
  status         text not null default 'open'
                 check (status in ('open', 'in_progress', 'resolved', 'dismissed')),
  admin_note     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  resolved_at    timestamptz
);
create index if not exists property_reports_status_idx   on public.property_reports(status, created_at desc);
create index if not exists property_reports_property_idx on public.property_reports(property_id);

alter table public.property_reports enable row level security;

-- send: only as yourself
drop policy if exists "reports insert own" on public.property_reports;
create policy "reports insert own" on public.property_reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open' and admin_note is null);

-- read: your own reports, admin reads all
drop policy if exists "reports read" on public.property_reports;
create policy "reports read" on public.property_reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));

-- change / delete: admin only
drop policy if exists "reports admin update" on public.property_reports;
create policy "reports admin update" on public.property_reports
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "reports admin delete" on public.property_reports;
create policy "reports admin delete" on public.property_reports
  for delete to authenticated
  using ((select public.is_admin()));

revoke all on public.property_reports from anon;
grant select, insert, update, delete on public.property_reports to authenticated;

-- keep updated_at / resolved_at right
create or replace function public.property_reports_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status in ('resolved', 'dismissed') and old.status not in ('resolved', 'dismissed') then
    new.resolved_at := now();
  elsif new.status in ('open', 'in_progress') then
    new.resolved_at := null;
  end if;
  return new;
end $$;
drop trigger if exists property_reports_touch on public.property_reports;
create trigger property_reports_touch before update on public.property_reports
  for each row execute function public.property_reports_touch();

-- bell notification for admins on every new report
create or replace function public.property_reports_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  select title into t from public.properties where id = new.property_id;
  perform public.notify(null, 'admins', 'New property report',
    coalesce(t, 'Property') || ': ' || left(new.message, 120), '/admin/property-reports');
  return new;
exception when others then
  return new; -- never block a report because of the bell
end $$;
drop trigger if exists property_reports_notify on public.property_reports;
create trigger property_reports_notify after insert on public.property_reports
  for each row execute function public.property_reports_notify();
