-- fix13: Restricted agents — admin-created logins that can only see
-- a hand-picked set of properties (e.g. 10 units for one partner).
-- Run in Supabase SQL Editor.

alter table public.agents
  add column if not exists restricted boolean not null default false;

create table if not exists public.agent_allowed_properties (
  agent_id    uuid not null references public.agents(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (agent_id, property_id)
);

alter table public.agent_allowed_properties enable row level security;

-- the agent can read their own allow-list
drop policy if exists "agent reads own allowed" on public.agent_allowed_properties;
create policy "agent reads own allowed" on public.agent_allowed_properties
  for select using (
    agent_id in (select id from public.agents where user_id = auth.uid())
  );

-- admins manage everything
drop policy if exists "admin manages allowed" on public.agent_allowed_properties;
create policy "admin manages allowed" on public.agent_allowed_properties
  for all using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  ) with check (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Vendor code shown on property cards (set during upload/edit)
alter table public.properties
  add column if not exists vendor_code text;
