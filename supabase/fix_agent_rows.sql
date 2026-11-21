-- Backfill: create a missing agents row for any signed-up agent account
-- (safe to run any time; does nothing if rows already exist).
insert into public.agents (user_id, name, email, phone, designation, approved)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)),
  u.email,
  u.raw_user_meta_data->>'phone',
  coalesce(u.raw_user_meta_data->>'designation', 'Agent'),
  false
from auth.users u
join public.profiles p on p.id = u.id and p.role = 'agent'
where not exists (select 1 from public.agents a where a.user_id = u.id)
  and not exists (select 1 from public.agents a2 where lower(a2.email) = lower(u.email));

-- See all agent accounts and their approval state:
select a.name, a.email, a.approved, a.suspended_at
from public.agents a order by a.created_at desc nulls last;
