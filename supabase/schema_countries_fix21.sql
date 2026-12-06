-- ============================================================
-- fix21: AGENT LOGIN COUNTRIES — managed by the admin
-- Admin → Agents → "Login countries": add / remove countries, or turn
-- the country check off. Run in Supabase SQL Editor.
-- ============================================================

-- current values (same as before: Tanzania, Switzerland, Algeria; check ON)
insert into public.app_settings(key, value) values ('agent_login_countries', 'TZ,CH,DZ')
on conflict (key) do nothing;
insert into public.app_settings(key, value) values ('agent_login_geo', 'on')
on conflict (key) do nothing;

-- Read by the login page BEFORE sign-in → safe, read-only, only these two values.
create or replace function public.agent_login_countries()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'enabled',   coalesce((select value from public.app_settings where key = 'agent_login_geo'), 'on') <> 'off',
    'countries', coalesce((select value from public.app_settings where key = 'agent_login_countries'), 'TZ,CH,DZ')
  );
$$;
revoke execute on function public.agent_login_countries() from public;
grant  execute on function public.agent_login_countries() to anon, authenticated;

-- Save: admin only. Codes are cleaned to 2-letter ISO codes.
create or replace function public.set_agent_login_countries(p_codes text[], p_enabled boolean)
returns json language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change login countries' using errcode = '42501';
  end if;
  select coalesce(string_agg(distinct upper(trim(c)), ',' order by upper(trim(c))), '')
    into v
    from unnest(coalesce(p_codes, '{}')) c
   where upper(trim(c)) ~ '^[A-Z]{2}$';

  insert into public.app_settings(key, value, updated_at) values ('agent_login_countries', v, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.app_settings(key, value, updated_at)
  values ('agent_login_geo', case when p_enabled then 'on' else 'off' end, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();

  return public.agent_login_countries();
end $$;
revoke execute on function public.set_agent_login_countries(text[], boolean) from public, anon;
grant  execute on function public.set_agent_login_countries(text[], boolean) to authenticated;
