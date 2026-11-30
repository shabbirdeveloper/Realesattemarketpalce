-- fix14: High Demand flag — a property sitting in MORE THAN ONE agent's
-- delegation basket / bookings gets a "High Demand" badge on its card.
-- Run in Supabase SQL Editor.

create or replace function public.high_demand_properties()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select di.property_id
  from public.delegation_items di
  join public.delegations d on d.id = di.delegation_id
  where di.status in ('selected', 'booked')
  group by di.property_id
  having count(distinct d.agent_id) >= 2
$$;

grant execute on function public.high_demand_properties() to authenticated;
grant execute on function public.high_demand_properties() to anon;
