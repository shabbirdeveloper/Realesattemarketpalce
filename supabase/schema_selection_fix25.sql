-- ============================================================
-- fix25: SHARE A SELECTION OF PROPERTIES WITH ONE LINK
-- An admin or approved agent ticks a few properties in the search list,
-- adds them to "Selected" and makes one link: /s/<token>.
-- Whoever opens the link sees those properties (no login), like the
-- single-property links of fix3: masked address, proposal photos only,
-- price only where "price in proposals" is on. Links expire (default 90 days).
-- Run once in the Supabase SQL Editor — safe to re-run.
-- ============================================================

create table if not exists public.selection_links (
  id           uuid primary key default gen_random_uuid(),
  created_by   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title        text check (title is null or length(title) <= 80),
  property_ids uuid[] not null check (cardinality(property_ids) between 1 and 50),
  token_hash   text not null unique,
  expires_at   timestamptz,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.selection_links enable row level security;

-- the creator (or an admin) sees and can revoke their own links
drop policy if exists "own selection links" on public.selection_links;
create policy "own selection links" on public.selection_links
  for select to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "revoke own selection links" on public.selection_links;
create policy "revoke own selection links" on public.selection_links
  for update to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()))
  with check (created_by = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "create selection links" on public.selection_links;
create policy "create selection links" on public.selection_links
  for insert to authenticated
  with check (created_by = (select auth.uid()) and ((select public.is_admin()) or (select public.is_active_agent())));
revoke all on public.selection_links from anon;
grant select, insert, update on public.selection_links to authenticated;

-- Make a link. Runs as the caller for the property check, so only properties
-- the caller can already see go into the link. Returns the plain token once.
create or replace function public.create_selection_link(p_ids uuid[], p_title text default null, p_days int default 90)
returns text language plpgsql security invoker
set search_path = public, extensions as $$
declare
  v_token text;
  v_ids   uuid[];
begin
  if not (public.is_admin() or public.is_active_agent()) then
    raise exception 'NOT_AUTHORIZED';
  end if;
  -- keep only real, not archived properties, in the order given
  select coalesce(array_agg(x.id order by x.ord), '{}') into v_ids
  from (
    select distinct on (u.id) u.id, u.ord
    from unnest(p_ids) with ordinality as u(id, ord)
    join public.properties p on p.id = u.id
    where p.archived_at is null
      and (public.is_admin() or coalesce(p.visible_agents, true))
    order by u.id, u.ord
  ) x;
  if cardinality(v_ids) = 0 then raise exception 'NO_PROPERTIES'; end if;
  if cardinality(v_ids) > 50 then raise exception 'TOO_MANY'; end if;
  v_token := encode(gen_random_bytes(18), 'hex');
  insert into public.selection_links (created_by, title, property_ids, token_hash, expires_at)
  values (auth.uid(), nullif(left(trim(coalesce(p_title, '')), 80), ''), v_ids,
          encode(digest(v_token, 'sha256'), 'hex'),
          now() + make_interval(days => least(greatest(p_days, 1), 365)));
  return v_token;
end; $$;
revoke execute on function public.create_selection_link(uuid[], text, int) from public, anon;
grant execute on function public.create_selection_link(uuid[], text, int) to authenticated;

-- Open a shared selection (no login): only these properties, only what a proposal shows.
create or replace function public.get_selection(p_token text)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions as $$
declare l record;
begin
  select * into l from public.selection_links
   where token_hash = encode(digest(p_token, 'sha256'), 'hex')
     and revoked_at is null
     and (expires_at is null or expires_at > now());
  if not found then return null; end if;

  return jsonb_build_object(
    'title', l.title,
    'created_at', l.created_at,
    'expires_at', l.expires_at,
    'properties', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'title', p.title, 'location', p.location, 'address', p.address,
        'property_type', p.property_type,
        'price', case when p.price_in_proposals then p.price end,
        'bedrooms', p.bedrooms, 'bathrooms', p.bathrooms,
        'max_guests', p.max_guests, 'size', p.size,
        'short_description', p.short_description,
        'full_description', p.full_description,
        'amenities', to_jsonb(coalesce(p.amenities, '{}')),
        'nearby', (select coalesce(jsonb_agg(jsonb_build_object('type', n.type, 'name', n.name, 'distance', n.distance)
                     order by n.sort_order), '[]'::jsonb)
                   from public.nearby_places n where n.property_id = p.id),
        'images', (select coalesce(jsonb_agg(jsonb_build_object('url', i.url, 'label', i.label)
                     order by i.sort_order), '[]'::jsonb)
                   from public.property_images i
                   where i.property_id = p.id and i.visible_proposals)
      ) order by u.ord), '[]'::jsonb)
      from unnest(l.property_ids) with ordinality as u(id, ord)
      join public.properties p on p.id = u.id
      where p.archived_at is null
    )
  );
end; $$;
revoke execute on function public.get_selection(text) from public;
grant execute on function public.get_selection(text) to anon, authenticated;

select 'fix25 applied' as status;
