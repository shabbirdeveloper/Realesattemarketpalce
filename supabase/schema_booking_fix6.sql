-- ============================================================
-- FIX 6 — Agent login security / account-sharing detection.
-- Har agent login par IP + device record hota hai. Naya IP ya
-- ek hi waqt do IP se use → admin ko notification (aur email,
-- agar Resend webhook laga hai) + agent ko dashboard warning.
-- Run once in Supabase SQL Editor.
-- ============================================================

create table if not exists public.login_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  ip         text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists login_events_user_idx on public.login_events(user_id, created_at desc);

alter table public.login_events enable row level security;
drop policy if exists "admin reads logins" on public.login_events;
create policy "admin reads logins" on public.login_events
  for select to authenticated using (public.is_admin());
-- inserts only via the definer function below

create or replace function public.log_login()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_headers jsonb;
  v_ip text;
  v_ua text;
  v_agent record;
  v_known boolean;
  v_concurrent boolean;
  v_ip_count int;
begin
  if v_uid is null then return jsonb_build_object('ok', false); end if;

  v_headers := coalesce(current_setting('request.headers', true), '{}')::jsonb;
  v_ip := split_part(coalesce(v_headers->>'x-forwarded-for',
                              v_headers->>'x-real-ip', ''), ',', 1);
  v_ua := left(coalesce(v_headers->>'user-agent', ''), 300);
  if v_ip = '' then v_ip := null; end if;

  select a.* into v_agent from public.agents a where a.user_id = v_uid;
  -- sirf agents ko track karna hai
  if v_agent.id is null then return jsonb_build_object('ok', true, 'tracked', false); end if;

  -- kya yeh IP pichhle 90 din mein pehle use hua?
  select exists (
    select 1 from public.login_events
    where user_id = v_uid and ip = v_ip
      and created_at > now() - interval '90 days'
  ) into v_known;

  -- kya pichhle 30 min mein kisi DOOSRE IP se bhi activity thi?
  select exists (
    select 1 from public.login_events
    where user_id = v_uid and ip is distinct from v_ip
      and created_at > now() - interval '30 minutes'
  ) into v_concurrent;

  select count(distinct ip) into v_ip_count
  from public.login_events where user_id = v_uid;

  insert into public.login_events(user_id, ip, user_agent)
  values (v_uid, v_ip, v_ua);

  -- Alerts (pehli login par nahi — tab sab kuch "naya" hota hai)
  if v_ip_count > 0 and not v_known then
    perform public.notify(
      null, 'admins',
      'Security: ' || v_agent.name || ' logged in from a NEW IP',
      'IP: ' || coalesce(v_ip, 'unknown') || ' · ' || coalesce(v_ua, '') ||
      '. If you suspect account sharing, consider suspending this agent.',
      '/admin/agents');
    perform public.notify(
      v_uid, null,
      'Login from a new device/IP detected',
      'If this was not you, please inform the admin. Reminder: sharing your login may lead to account suspension.',
      '/agent');
  end if;

  if v_concurrent then
    perform public.notify(
      null, 'admins',
      'Security: ' || v_agent.name || ' account is being used from 2 IPs at the same time',
      'Possible account sharing. Review the IPs and suspend the account if needed.',
      '/admin/agents');
  end if;

  return jsonb_build_object(
    'ok', true, 'tracked', true,
    'new_ip', (v_ip_count > 0 and not v_known),
    'concurrent', v_concurrent);
end $$;

grant execute on function public.log_login() to authenticated;

-- Admin helper: kis agent ne kin IPs se login kiya (last 30 days)
create or replace function public.agent_login_summary()
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select case when public.is_admin() then
    coalesce(jsonb_agg(t), '[]'::jsonb)
  else '[]'::jsonb end
  from (
    select a.name, a.email,
           count(distinct e.ip) as ip_count,
           array_agg(distinct e.ip) as ips,
           max(e.created_at) as last_login
    from public.login_events e
    join public.agents a on a.user_id = e.user_id
    where e.created_at > now() - interval '30 days'
    group by a.name, a.email
    order by ip_count desc
  ) t;
$$;

grant execute on function public.agent_login_summary() to authenticated;
