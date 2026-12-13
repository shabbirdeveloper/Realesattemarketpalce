-- ============================================================
-- fix23: DELEGATION DOCUMENTS
-- Covering Letter · Proposal (with schedules + terms) · Invoice and Contract
-- One set per delegation. The admin fills the prices and issues it;
-- the delegation's agent can open it once it is issued.
-- Run in Supabase SQL Editor.
-- ============================================================

create table if not exists public.delegation_docs (
  delegation_id uuid primary key references public.delegations(id) on delete cascade,
  data          jsonb not null default '{}'::jsonb,   -- everything shown in the documents
  status        text  not null default 'draft' check (status in ('draft', 'issued')),
  updated_by    uuid,
  updated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now()
);

alter table public.delegation_docs enable row level security;

-- admin: everything
drop policy if exists "docs admin all" on public.delegation_docs;
create policy "docs admin all" on public.delegation_docs
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- agent: read the ISSUED documents of their own delegations
drop policy if exists "docs agent reads issued" on public.delegation_docs;
create policy "docs agent reads issued" on public.delegation_docs
  for select to authenticated
  using (
    status = 'issued'
    and delegation_id in (
      select d.id from public.delegations d
      join public.agents a on a.id = d.agent_id
      where a.user_id = (select auth.uid())
    )
  );

revoke all on public.delegation_docs from anon;
grant select, insert, update, delete on public.delegation_docs to authenticated;
