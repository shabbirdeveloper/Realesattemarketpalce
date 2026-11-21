-- ============================================================
-- FIX 1: pgcrypto (digest / gen_random_bytes) lives in the
-- "extensions" schema on Supabase — include it in search_path.
-- Run this in the SQL Editor after schema_booking.sql.
-- ============================================================

create or replace function public.create_share_link(p_quotation uuid, p_days int default 30)
returns text language plpgsql security definer
set search_path = public, extensions as $$
declare v_agent uuid; v_token text;
begin
  select id into v_agent from public.agents
   where user_id = auth.uid() and approved = true and suspended_at is null;
  if v_agent is null then raise exception 'NOT_AUTHORIZED'; end if;
  if not exists (select 1 from public.quotations where id = p_quotation and agent_id = v_agent) then
    raise exception 'NOT_AUTHORIZED: quotation not owned by agent';
  end if;
  v_token := encode(gen_random_bytes(24), 'hex');
  insert into public.share_links (quotation_id, agent_id, token_hash, expires_at)
  values (p_quotation, v_agent, encode(digest(v_token, 'sha256'), 'hex'),
          now() + make_interval(days => greatest(p_days, 1)));
  return v_token;
end; $$;

create or replace function public.get_proposal(p_token text)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions as $$
declare l record; q record; d record; a record;
begin
  select * into l from public.share_links
   where token_hash = encode(digest(p_token, 'sha256'), 'hex')
     and revoked_at is null
     and (expires_at is null or expires_at > now());
  if not found then return null; end if;

  select * into q from public.quotations where id = l.quotation_id;
  select * into d from public.delegations where id = q.delegation_id;
  select name, email, phone, avatar into a from public.agents where id = q.agent_id;

  return jsonb_build_object(
    'number', q.number, 'version', q.version, 'provisional', q.provisional,
    'total_minor', q.total_minor, 'currency', q.currency,
    'valid_until', q.valid_until, 'created_at', q.created_at,
    'delegation', jsonb_build_object('name', d.name, 'event', d.event_name,
                                     'arrival', d.arrival, 'departure', d.departure,
                                     'guests', d.total_guests),
    'agent', jsonb_build_object('name', a.name, 'email', a.email,
                                'phone', a.phone, 'avatar', a.avatar),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'title', qi.property_title, 'location', qi.location,
        'image', qi.image_url, 'group', qi.group_name,
        'units', qi.units, 'capacity', qi.capacity,
        'check_in', qi.check_in, 'check_out', qi.check_out, 'guests', qi.guests,
        'unit_price_minor', case when qi.show_price then qi.unit_price_minor end,
        'basis', qi.basis,
        'line_total_minor', case when qi.show_price then qi.line_total_minor end
      ) order by qi.sort_order), '[]'::jsonb)
      from public.quotation_items qi where qi.quotation_id = q.id)
  );
end; $$;

grant execute on function public.get_proposal(text) to anon, authenticated;
