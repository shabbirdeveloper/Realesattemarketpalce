-- ============================================================
-- fix18: LIVE PROPERTY STATUS on every property card
--   Available   → nobody has it in a delegation
--   High Demand → an agent added it to a delegation
--   Offered     → the client accepted the proposal (or booking made, payment pending)
--   Booked      → the agent paid (booking payment = paid)
-- Highest stage across all agents wins. Only the property id + stage
-- are returned — no agent or client details are exposed.
-- Run in Supabase SQL Editor — safe to re-run.
-- ============================================================

create or replace function public.property_stages()
returns table (property_id uuid, stage text)
language sql stable security definer set search_path = public as $$
  with s as (
    -- Booked: paid booking
    select bi.property_id, 4 as rank
    from public.booking_items bi
    join public.bookings b on b.id = bi.booking_id
    where b.status <> 'Cancelled' and b.payment_status = 'paid'

    union all
    -- Offered: booking exists but not paid yet
    select bi.property_id, 3
    from public.booking_items bi
    join public.bookings b on b.id = bi.booking_id
    where b.status <> 'Cancelled' and coalesce(b.payment_status, 'awaiting') <> 'paid'

    union all
    -- Offered: client accepted the proposal for this delegation
    select di.property_id, 3
    from public.delegation_items di
    where di.status in ('selected', 'booked')
      and exists (
        select 1 from public.quotations q
        where q.delegation_id = di.delegation_id and q.client_status = 'accepted'
      )

    union all
    -- High Demand: in any agent's delegation
    select di.property_id, 2
    from public.delegation_items di
    where di.status in ('selected', 'booked')
  )
  select property_id,
         case max(rank) when 4 then 'booked' when 3 then 'offered' else 'high_demand' end
  from s
  group by property_id
$$;

revoke execute on function public.property_stages() from public, anon;
grant execute on function public.property_stages() to authenticated;

select 'fix18 applied' as status;
