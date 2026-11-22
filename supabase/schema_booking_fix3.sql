-- ============================================================
-- FIX 3: Direct single-property share links (admin/agent se banein,
-- recipient bina login poori property dekh sake). Run in SQL Editor.
-- ============================================================

create table if not exists public.property_links (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  created_by  uuid,
  token_hash  text not null unique,
  expires_at  timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.property_links enable row level security;

drop policy if exists "manage property links" on public.property_links;
create policy "manage property links" on public.property_links
  for all to authenticated
  using (public.is_admin() or created_by = auth.uid())
  with check (public.is_admin() or created_by = auth.uid());

-- Create a link (admin or approved agent). Returns the plain token once.
create or replace function public.create_property_link(p_property uuid, p_days int default 90)
returns text language plpgsql security definer
set search_path = public, extensions as $$
declare v_token text;
begin
  if not (public.is_admin() or public.is_active_agent()) then
    raise exception 'NOT_AUTHORIZED';
  end if;
  v_token := encode(gen_random_bytes(18), 'hex');
  insert into public.property_links (property_id, created_by, token_hash, expires_at)
  values (p_property, auth.uid(), encode(digest(v_token, 'sha256'), 'hex'),
          now() + make_interval(days => greatest(p_days, 1)));
  return v_token;
end; $$;

-- Open a shared property (anonymous): full details, proposal-visible images.
create or replace function public.get_shared_property(p_token text)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions as $$
declare l record; p record;
begin
  select * into l from public.property_links
   where token_hash = encode(digest(p_token, 'sha256'), 'hex')
     and revoked_at is null
     and (expires_at is null or expires_at > now());
  if not found then return null; end if;

  select * into p from public.properties where id = l.property_id;
  if not found or p.archived_at is not null then return null; end if;

  return jsonb_build_object(
    'title', p.title, 'location', p.location, 'address', p.address,
    'property_type', p.property_type, 'status', p.status,
    'price', case when p.price_in_proposals then p.price end,
    'bedrooms', p.bedrooms, 'bathrooms', p.bathrooms,
    'max_guests', p.max_guests, 'size', p.size,
    'short_description', p.short_description,
    'full_description', p.full_description,
    'amenities', to_jsonb(coalesce(p.amenities, '{}')),
    'highlights', to_jsonb(coalesce(p.highlights, '{}')),
    'images', (select coalesce(jsonb_agg(jsonb_build_object('url', i.url, 'label', i.label)
                 order by i.sort_order), '[]'::jsonb)
               from public.property_images i
               where i.property_id = p.id and i.visible_proposals)
  );
end; $$;

grant execute on function public.get_shared_property(text) to anon, authenticated;
