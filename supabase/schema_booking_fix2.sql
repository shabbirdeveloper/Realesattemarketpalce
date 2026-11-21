-- ============================================================
-- FIX 2: per-property pages inside private share links.
--  - get_proposal now also returns property_id per item
--  - get_proposal_property(token, property_id): full authorized
--    details of ONE property, only if it belongs to that proposal.
-- Run after schema_booking_fix1.sql.
-- ============================================================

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
        'property_id', qi.property_id,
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

-- One property, full authorized details, strictly inside the shared proposal
create or replace function public.get_proposal_property(p_token text, p_property uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions as $$
declare l record; q record; p record;
begin
  select * into l from public.share_links
   where token_hash = encode(digest(p_token, 'sha256'), 'hex')
     and revoked_at is null
     and (expires_at is null or expires_at > now());
  if not found then return null; end if;

  select * into q from public.quotations where id = l.quotation_id;

  -- the property MUST belong to this exact shared proposal
  if not exists (select 1 from public.quotation_items qi
                 where qi.quotation_id = q.id and qi.property_id = p_property) then
    return null;
  end if;

  select * into p from public.properties where id = p_property;
  if not found or not p.allow_share then return null; end if;

  return jsonb_build_object(
    'title', p.title, 'location', p.location, 'address', p.address,
    'property_type', p.property_type,
    'bedrooms', p.bedrooms, 'bathrooms', p.bathrooms,
    'max_guests', p.max_guests, 'size', p.size,
    'short_description', p.short_description,
    'full_description', p.full_description,
    'amenities', to_jsonb(coalesce(p.amenities, '{}')),
    'highlights', to_jsonb(coalesce(p.highlights, '{}')),
    'images', (select coalesce(jsonb_agg(jsonb_build_object('url', i.url, 'label', i.label)
                 order by i.sort_order), '[]'::jsonb)
               from public.property_images i
               where i.property_id = p.id and i.visible_proposals),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'group', qi.group_name, 'units', qi.units, 'capacity', qi.capacity,
        'check_in', qi.check_in, 'check_out', qi.check_out, 'guests', qi.guests,
        'unit_price_minor', case when qi.show_price then qi.unit_price_minor end,
        'basis', qi.basis,
        'line_total_minor', case when qi.show_price then qi.line_total_minor end
      ) order by qi.sort_order), '[]'::jsonb)
      from public.quotation_items qi
      where qi.quotation_id = q.id and qi.property_id = p_property)
  );
end; $$;

grant execute on function public.get_proposal_property(text, uuid) to anon, authenticated;
