-- ============================================================
-- Link agent profiles to their login accounts (by matching email).
-- Fixes "agent stuck on Loading": the agents row existed but its
-- user_id was NULL, so login could not find the profile.
-- Safe to run any time.
-- ============================================================

-- 1) Attach auth account to the agent profile with the same email
update public.agents a
set user_id = u.id
from auth.users u
where a.user_id is null
  and lower(a.email) = lower(u.email);

-- 2) Make sure those accounts have the 'agent' role
--    (never touches the admin account)
insert into public.profiles (id, role)
select u.id, 'agent'
from auth.users u
join public.agents a on a.user_id = u.id
on conflict (id) do update
  set role = 'agent'
  where public.profiles.role is distinct from 'admin';

-- 3) Check the result — user_id must NOT be null now
select name, email, approved, user_id is not null as linked
from public.agents
order by created_at desc nulls last;
