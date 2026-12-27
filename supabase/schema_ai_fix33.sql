-- ============================================================
-- fix33: ONE AI ENGINE (chat assistant, automatic checks, monitoring, AI Center)
-- Run after fix31 (and fix32). Safe to re-run. Adds only; no existing data is changed or deleted.
--
--  - People use their own login. Everything the assistant reads goes through the existing row-level security.
--  - Writes of the AI server need the login of the person AND the worker secret (ai_* functions with p_key).
--  - An action (proposal, booking request) is only stored as a suggestion. The person confirms it, once, within 30 minutes.
--  - The monitor works with plain queries, without AI and without cost.
-- Also closes a gap: an agent could set "approved" on an own proposal through the API (trigger guard_proposal).
-- ============================================================

-- ---------- settings ----------
create table if not exists public.ai_settings (
  id int primary key default 1 check (id = 1),
  config jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.ai_settings (config) values ('{
  "primary": "anthropic", "fallback": "openai",
  "models": {"anthropic": "claude-haiku-5-5", "openai": ""},
  "max_tokens": 3000, "timeout_s": 40,
  "user_hour": 40, "user_day": 150, "day_tokens": 3000000, "month_tokens": 40000000, "month_usd": 50, "alert_pct": 80,
  "keep_days": 180, "vendor_silent_h": 24, "offer_soon_h": 12, "proposal_wait_h": 12
}') on conflict (id) do nothing;

create table if not exists public.ai_modules (
  key          text primary key,
  title        text not null,
  about        text not null default '',
  pos          int not null default 0,
  enabled      boolean not null default true,
  roles        text[] not null default '{admin,agent}',
  model        text not null default '' check (length(model) <= 80),   -- '' = the general model
  month_tokens bigint check (month_tokens is null or month_tokens >= 0),
  blocked      text not null default '',                               -- why it cannot be switched on yet
  updated_at   timestamptz not null default now()
);
insert into public.ai_modules (key, title, about, pos, enabled, roles, blocked) values
  ('assistant',       'AI assistant (main switch)', 'Off: no AI anywhere. The website works as before.', 1, true, '{admin,agent}', ''),
  ('chat',            'Floating chat', 'The round button at the bottom right.', 2, true, '{admin,agent}', ''),
  ('interactive',     'Free questions', 'Off: only the ready-made questions, without AI cost.', 3, true, '{admin,agent}', ''),
  ('autonomous',      'Automatic checks', 'Reads vendor mails and checks proposals and contracts by itself.', 4, true, '{admin}', ''),
  ('proactive',       'Monitoring', 'Reminders for deadlines and open work. Plain queries, no AI cost.', 5, true, '{admin,agent}', ''),
  ('planner',         'Accommodation planner', 'Plans homes for a delegation in the chat.', 6, true, '{admin,agent}', ''),
  ('property_search', 'Property search in words', 'Finds properties from a normal sentence.', 7, true, '{admin,agent}', ''),
  ('vendor_email',    'Vendor e-mails', 'Reads the replies of the owners.', 8, true, '{admin}', ''),
  ('proposal',        'Proposals', 'Drafts in the chat, and a check when a proposal is submitted.', 9, true, '{admin,agent}', ''),
  ('contract',        'Contract check', 'Compares issued documents with the delegation. Never signs or changes anything.', 10, true, '{admin}', ''),
  ('extraction',      'Read property documents', 'Fills the property form from a PDF, photo or text, for review.', 11, true, '{admin}', ''),
  ('copilot',         'Admin questions', 'Open work, bookings and figures for the admin.', 12, true, '{admin}', ''),
  ('multilingual',    'Languages', 'Drafts and translations in German, French, Italian and others. Answers are always in English.', 13, true, '{admin,agent}', ''),
  ('buyback',         'Buyback', 'Summary of buyback requests.', 14, false, '{admin}', 'There is no buyback function in the platform yet (rules open).'),
  ('pricing',         'Price ideas', 'Price comparison and suggestions.', 15, false, '{admin}', 'Needs enough booking data and an approval.')
on conflict (key) do nothing;

create table if not exists public.ai_prices (
  provider text not null, model text not null,
  in_usd   numeric not null check (in_usd >= 0),   -- per million tokens
  out_usd  numeric not null check (out_usd >= 0),
  updated_at timestamptz not null default now(),
  primary key (provider, model)
);
insert into public.ai_prices (provider, model, in_usd, out_usd) values
  ('anthropic', 'claude-haiku-5-5', 0.10, 0.50), ('anthropic', 'claude-sonnet-5-6', 2, 10), ('anthropic', 'claude-opus-5-6', 4, 20)  -- list prices, 27 Dec 2026
on conflict do nothing;

create table if not exists public.ai_user_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day_requests int not null check (day_requests between 0 and 5000),
  updated_at timestamptz not null default now()
);

-- ---------- conversations (private: not even the admin reads them) ----------
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation' check (length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_conv_user_idx on public.ai_conversations (user_id, updated_at desc);
create table if not exists public.ai_approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  tool text not null, title text not null, args jsonb not null, details jsonb not null default '[]',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired', 'executed', 'failed')),
  expires_at timestamptz not null, decided_at timestamptz, decided_by uuid, executed_at timestamptz, result text,
  created_at timestamptz not null default now()
);
create index if not exists ai_appr_idx on public.ai_approvals (status, created_at desc);
create table if not exists public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (length(content) <= 20000),
  cards jsonb not null default '[]',
  approval_id uuid references public.ai_approvals(id) on delete set null,
  status text not null default 'ok' check (status in ('ok', 'stopped', 'failed')),
  direct boolean not null default false,          -- answered without AI
  created_at timestamptz not null default now()
);
create index if not exists ai_msg_conv_idx on public.ai_messages (conversation_id, id);
create table if not exists public.ai_tool_runs (
  id bigint generated always as identity primary key,
  user_id uuid, conversation_id uuid references public.ai_conversations(id) on delete set null,
  tool text not null, args jsonb not null default '{}', ok boolean not null, ms int not null default 0, error text,
  created_at timestamptz not null default now()
);
create index if not exists ai_tool_idx on public.ai_tool_runs (created_at desc);

-- result of an automatic check; a person decides what to do with it
create table if not exists public.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('proposal', 'contract', 'vendor_reply')),
  entity_id uuid not null,
  title text not null default '',
  checks jsonb not null default '[]',             -- [{ ok: true | false | null, text }]
  summary text not null default '', by_ai boolean not null default false,
  status text not null default 'open' check (status in ('open', 'done')),
  done_by uuid, done_at timestamptz,
  created_at timestamptz not null default now(),
  unique (kind, entity_id)
);
-- what the monitor found
create table if not exists public.ai_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,   -- null = for the admins
  kind text not null, dedupe text not null unique,
  title text not null, body text not null default '', link text not null default '',
  status text not null default 'open' check (status in ('open', 'dismissed', 'closed')),
  created_at timestamptz not null default now(), closed_at timestamptz
);
create index if not exists ai_alert_idx on public.ai_alerts (status, user_id);

alter table public.ai_usage add column if not exists user_id uuid;
alter table public.ai_usage add column if not exists conversation_id uuid;
alter table public.ai_usage add column if not exists cost_usd numeric;
create index if not exists ai_usage_time_idx on public.ai_usage (created_at);

-- ---------- rights ----------
do $$ declare t text; begin
  foreach t in array array['ai_settings', 'ai_modules', 'ai_prices', 'ai_user_limits', 'ai_conversations', 'ai_messages', 'ai_approvals', 'ai_tool_runs', 'ai_reviews', 'ai_alerts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, public, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['ai_settings', 'ai_modules', 'ai_prices', 'ai_user_limits', 'ai_tool_runs', 'ai_reviews'] loop
    execute format('drop policy if exists "admin reads" on public.%I', t);
    execute format('create policy "admin reads" on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
end $$;
drop policy if exists "own chats" on public.ai_conversations;
create policy "own chats" on public.ai_conversations for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "delete own chats" on public.ai_conversations;
create policy "delete own chats" on public.ai_conversations for delete to authenticated using (user_id = (select auth.uid()));
grant delete on public.ai_conversations to authenticated;
drop policy if exists "own chat messages" on public.ai_messages;
create policy "own chat messages" on public.ai_messages for select to authenticated using (conversation_id in (select id from public.ai_conversations where user_id = (select auth.uid())));
drop policy if exists "own approvals" on public.ai_approvals;
create policy "own approvals" on public.ai_approvals for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "own alerts" on public.ai_alerts;
create policy "own alerts" on public.ai_alerts for select to authenticated using (user_id = (select auth.uid()) or (user_id is null and (select public.is_admin())));

-- ---------- helpers ----------
create or replace function public.ai_role() returns text language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null when public.is_admin() then 'admin' when public.is_active_agent() then 'agent'
    else (select nullif(p.role, 'agent') from public.profiles p where p.id = auth.uid() and p.role in ('customer', 'vendor')) end;
$$;
create or replace function public.ai_conf() returns jsonb language sql stable security definer set search_path = public as $$ select config from public.ai_settings where id = 1 $$;
/* p_role null = the system itself */
create or replace function public.ai_on(p_key text, p_role text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from public.ai_modules where key = 'assistant'), false)
     and exists (select 1 from public.ai_modules m where m.key = p_key and m.enabled and m.blocked = '' and (p_role is null or p_role = any (m.roles)));
$$;
create or replace function public.ai_cost(p_provider text, p_model text, p_in bigint, p_out bigint) returns numeric language sql stable security definer set search_path = public as $$
  select round((p_in * in_usd + p_out * out_usd) / 1000000, 6) from public.ai_prices where provider = p_provider and model = p_model;
$$;
/* '' or the limit that is reached */
create or replace function public.ai_over_budget(p_module text) returns text language plpgsql stable security definer set search_path = public as $$
declare c jsonb := public.ai_conf(); d bigint; m bigint; usd numeric; mm bigint; lim bigint;
begin
  select coalesce(sum(tokens_in + tokens_out) filter (where created_at >= date_trunc('day', now())), 0), coalesce(sum(tokens_in + tokens_out), 0), coalesce(sum(cost_usd), 0),
         coalesce(sum(tokens_in + tokens_out) filter (where module = p_module), 0)
    into d, m, usd, mm from public.ai_usage where created_at >= date_trunc('month', now());
  select month_tokens into lim from public.ai_modules where key = p_module;
  return case when d >= (c ->> 'day_tokens')::bigint then 'day' when m >= (c ->> 'month_tokens')::bigint or usd >= (c ->> 'month_usd')::numeric then 'month' when lim is not null and mm >= lim then 'module' else '' end;
end $$;

-- ---------- chat server (login of the person + secret) ----------
/* Checks everything, stores the question and returns the conversation and the settings.
   Errors: NOT_ALLOWED MODULE_OFF LIMIT_HOUR LIMIT_DAY LIMIT_BUDGET BAD_TEXT NOT_FOUND */
create or replace function public.ai_begin(p_key text, p_conversation uuid, p_text text, p_direct boolean default false, p_module text default 'interactive')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_role text; c jsonb := public.ai_conf(); v_conv uuid := p_conversation; v_text text := trim(coalesce(p_text, '')); h int; d int; lim int; v_hist jsonb;
begin
  perform public.worker_check(p_key);
  v_role := public.ai_role();
  if v_uid is null or v_role is null then raise exception 'NOT_ALLOWED'; end if;
  if not public.ai_on(case when p_module = 'extraction' then 'extraction' else 'chat' end, v_role) or (not p_direct and not public.ai_on(p_module, v_role)) then raise exception 'MODULE_OFF'; end if;
  if v_text = '' or length(v_text) > 6000 then raise exception 'BAD_TEXT'; end if;
  perform pg_advisory_xact_lock(hashtext('ai:' || v_uid::text));
  select count(*) filter (where m.created_at > now() - interval '1 hour'), count(*) into h, d
    from public.ai_messages m join public.ai_conversations k on k.id = m.conversation_id where k.user_id = v_uid and m.role = 'user' and m.created_at > now() - interval '1 day';
  if h >= (c ->> 'user_hour')::int then raise exception 'LIMIT_HOUR'; end if;
  lim := coalesce((select day_requests from public.ai_user_limits where user_id = v_uid), (c ->> 'user_day')::int);
  if d >= lim then raise exception 'LIMIT_DAY'; end if;
  if not p_direct and public.ai_over_budget(p_module) <> '' then raise exception 'LIMIT_BUDGET'; end if;

  if v_conv is null then
    insert into public.ai_conversations (user_id, title) values (v_uid, left(regexp_replace(v_text, '\s+', ' ', 'g'), 80)) returning id into v_conv;
  else
    update public.ai_conversations set updated_at = now() where id = v_conv and user_id = v_uid;
    if not found then raise exception 'NOT_FOUND'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('role', x.role, 'content', left(x.content, 6000)) order by x.id), '[]') into v_hist
    from (select * from public.ai_messages where conversation_id = v_conv and status <> 'failed' order by id desc limit 24) x;
  insert into public.ai_messages (conversation_id, role, content, direct) values (v_conv, 'user', v_text, p_direct);
  return jsonb_build_object('conversation', v_conv, 'history', v_hist, 'role', v_role, 'agent', public.current_agent_id(), 'config', c,
    'modules', (select coalesce(jsonb_object_agg(key, model), '{}') from public.ai_modules where public.ai_on(key, v_role)));
end $$;

create or replace function public.ai_own_conversation(p_conversation uuid) returns void language plpgsql stable security definer set search_path = public as $$
begin if not exists (select 1 from public.ai_conversations where id = p_conversation and user_id = auth.uid()) then raise exception 'NOT_ALLOWED'; end if; end $$;

create or replace function public.ai_finish(p_key text, p_conversation uuid, p_text text, p_cards jsonb default '[]', p_approval uuid default null, p_status text default 'ok', p_direct boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  perform public.worker_check(p_key); perform public.ai_own_conversation(p_conversation);
  insert into public.ai_messages (conversation_id, role, content, cards, approval_id, status, direct)
  values (p_conversation, 'assistant', left(coalesce(p_text, ''), 20000), coalesce(p_cards, '[]'), (select id from public.ai_approvals where id = p_approval and user_id = auth.uid()), p_status, p_direct) returning id into v_id;
  return v_id;
end $$;

create or replace function public.ai_log_usage(p_key text, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare i int := coalesce((p ->> 'in')::int, 0); o int := coalesce((p ->> 'out')::int, 0);
begin
  perform public.worker_check(p_key);
  insert into public.ai_usage (module, provider, model, mode, ok, tokens_in, tokens_out, ms, error, entity_id, user_id, conversation_id, cost_usd)
  values (left(p ->> 'module', 60), left(p ->> 'provider', 40), left(p ->> 'model', 80), case when auth.uid() is null then 'autonomous' else 'interactive' end, (p ->> 'ok')::boolean,
          i, o, coalesce((p ->> 'ms')::int, 0), left(p ->> 'error', 200), nullif(p ->> 'entity', '')::uuid, auth.uid(), nullif(p ->> 'conversation', '')::uuid, public.ai_cost(p ->> 'provider', p ->> 'model', i, o));
end $$;
-- the mail worker of fix31 uses this name; now with the cost
create or replace function public.worker_ai_log(p_key text, p jsonb)
returns void language sql security definer set search_path = public as $$ select public.ai_log_usage(p_key, p) $$;

create or replace function public.ai_log_tool(p_key text, p_conversation uuid, p_tool text, p_args jsonb, p_ok boolean, p_ms int, p_error text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.worker_check(p_key); perform public.ai_own_conversation(p_conversation);
  insert into public.ai_tool_runs (user_id, conversation_id, tool, args, ok, ms, error) values (auth.uid(), p_conversation, left(p_tool, 60), coalesce(p_args, '{}'), p_ok, p_ms, left(p_error, 200));
end $$;

/* store a suggestion; nothing happens yet */
create or replace function public.ai_propose(p_key text, p_conversation uuid, p_tool text, p_title text, p_args jsonb, p_details jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.worker_check(p_key); perform public.ai_own_conversation(p_conversation);
  update public.ai_approvals set status = 'expired' where conversation_id = p_conversation and status = 'pending'; -- only the newest one can be confirmed
  insert into public.ai_approvals (user_id, conversation_id, tool, title, args, details, expires_at) values (auth.uid(), p_conversation, p_tool, left(p_title, 200), p_args, coalesce(p_details, '[]'), now() + interval '30 minutes') returning id into v_id;
  return v_id;
end $$;
/* the person said yes: hand out the stored values exactly once */
create or replace function public.ai_take_approval(p_key text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public.worker_check(p_key);
  select * into r from public.ai_approvals where id = p_id and user_id = auth.uid() for update;
  if not found or public.ai_role() is null then raise exception 'NOT_ALLOWED'; end if;
  if r.status = 'pending' and r.expires_at <= now() then update public.ai_approvals set status = 'expired' where id = p_id; return '{"expired": true}'; end if;
  if r.status <> 'pending' then raise exception 'NOT_OPEN'; end if;
  update public.ai_approvals set status = 'approved', decided_at = now(), decided_by = auth.uid() where id = p_id;
  return jsonb_build_object('tool', r.tool, 'args', r.args, 'title', r.title, 'conversation', r.conversation_id, 'role', public.ai_role(), 'agent', public.current_agent_id());
end $$;
create or replace function public.ai_done_approval(p_key text, p_id uuid, p_ok boolean, p_result text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.worker_check(p_key);
  update public.ai_approvals set status = case when p_ok then 'executed' else 'failed' end, executed_at = now(), result = left(p_result, 500) where id = p_id and user_id = auth.uid() and status = 'approved';
  if found then insert into public.audit_logs (actor, action, entity, entity_id, detail) select auth.uid(), 'ai.' || tool, 'ai_approval', id::text, jsonb_build_object('title', title, 'ok', p_ok, 'result', left(p_result, 200)) from public.ai_approvals where id = p_id; end if;
end $$;

-- ---------- called by the browser ----------
create or replace function public.ai_reject(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ai_approvals set status = 'rejected', decided_at = now(), decided_by = auth.uid() where id = p_id and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'NOT_OPEN'; end if;
end $$;
create or replace function public.ai_dismiss_alert(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.ai_alerts set status = 'dismissed' where id = p_id and status = 'open' and (user_id = auth.uid() or (user_id is null and public.is_admin()));
end $$;
/* what the chat button needs */
create or replace function public.ai_state() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_role text := public.ai_role();
begin
  if v_role is null or not public.ai_on('chat', v_role) then return '{"on": false}'; end if;
  return jsonb_build_object('on', true, 'role', v_role, 'modules', (select coalesce(jsonb_agg(key), '[]') from public.ai_modules where public.ai_on(key, v_role)),
    'alerts', case when public.ai_on('proactive', v_role) then (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'link', a.link) order by a.created_at desc), '[]')
        from (select * from public.ai_alerts where status = 'open' and (user_id = auth.uid() or (user_id is null and v_role = 'admin')) order by created_at desc limit 20) a) else '[]' end);
end $$;

-- ---------- AI Center (admin) ----------
create or replace function public.ai_audit(p_what text, p_detail jsonb) returns void language sql security definer set search_path = public as $$
  insert into public.audit_logs (actor, action, entity, entity_id, detail) values (auth.uid(), 'ai_config.' || p_what, 'ai_settings', p_what, p_detail);
$$;
create or replace function public.ai_save_settings(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare c jsonb := public.ai_conf(); n jsonb := '{}'; r record; v numeric;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  for r in select * from (values ('max_tokens', 500, 16000), ('timeout_s', 5, 50), ('user_hour', 1, 1000), ('user_day', 1, 5000), ('day_tokens', 0, 1000000000), ('month_tokens', 0, 10000000000), ('month_usd', 0, 100000),
      ('alert_pct', 10, 100), ('keep_days', 1, 3650), ('vendor_silent_h', 1, 720), ('offer_soon_h', 1, 240), ('proposal_wait_h', 1, 720)) x(k, lo, hi) loop
    if p ? r.k then
      if p ->> r.k !~ '^\d{1,12}(\.\d{1,4})?$' then raise exception 'BAD_VALUE: %', r.k; end if;
      v := (p ->> r.k)::numeric; if v < r.lo or v > r.hi then raise exception 'BAD_VALUE: %', r.k; end if;
      n := n || jsonb_build_object(r.k, case when r.k = 'month_usd' then v else trunc(v) end);
    end if;
  end loop;
  if p ? 'primary' then if p ->> 'primary' not in ('anthropic', 'openai') then raise exception 'BAD_VALUE: primary'; end if; n := n || jsonb_build_object('primary', p ->> 'primary'); end if;
  if p ? 'fallback' then if p ->> 'fallback' not in ('anthropic', 'openai', '') then raise exception 'BAD_VALUE: fallback'; end if; n := n || jsonb_build_object('fallback', p ->> 'fallback'); end if;
  if p ? 'models' then
    if coalesce(p #>> '{models,anthropic}', '') !~ '^[A-Za-z0-9._:-]{0,80}$' or coalesce(p #>> '{models,openai}', '') !~ '^[A-Za-z0-9._:-]{0,80}$' then raise exception 'BAD_VALUE: models'; end if;
    n := n || jsonb_build_object('models', jsonb_build_object('anthropic', coalesce(p #>> '{models,anthropic}', ''), 'openai', coalesce(p #>> '{models,openai}', '')));
  end if;
  update public.ai_settings set config = c || n, updated_at = now(), updated_by = auth.uid() where id = 1;
  perform public.ai_audit('settings', jsonb_build_object('old', c, 'new', c || n));
  return c || n;
end $$;
create or replace function public.ai_save_module(p_module text, p_enabled boolean, p_roles text[], p_model text default '', p_month_tokens bigint default null) returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into o from public.ai_modules where key = p_module for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_enabled and o.blocked <> '' then raise exception 'NOT_AVAILABLE'; end if;
  if p_roles is null or not (p_roles <@ array['admin', 'agent', 'vendor', 'customer']) or coalesce(p_model, '') !~ '^[A-Za-z0-9._:-]{0,80}$' then raise exception 'BAD_VALUE'; end if;
  if p_module in ('copilot', 'extraction', 'contract', 'autonomous', 'vendor_email') and not (p_roles <@ array['admin']) then raise exception 'ADMIN_ONLY'; end if;
  update public.ai_modules set enabled = p_enabled, roles = p_roles, model = coalesce(p_model, ''), month_tokens = p_month_tokens, updated_at = now() where key = p_module;
  perform public.ai_audit('module', jsonb_build_object('module', p_module, 'old', jsonb_build_object('enabled', o.enabled, 'roles', o.roles, 'model', o.model, 'tokens', o.month_tokens), 'new', jsonb_build_object('enabled', p_enabled, 'roles', p_roles, 'model', p_model, 'tokens', p_month_tokens)));
end $$;
create or replace function public.ai_save_price(p_provider text, p_model text, p_in numeric, p_out numeric) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_provider not in ('anthropic', 'openai') or coalesce(p_model, '') !~ '^[A-Za-z0-9._:-]{1,80}$' or p_in is null or p_out is null or p_in < 0 or p_out < 0 or p_in > 10000 or p_out > 10000 then raise exception 'BAD_VALUE'; end if;
  insert into public.ai_prices (provider, model, in_usd, out_usd) values (p_provider, p_model, p_in, p_out) on conflict (provider, model) do update set in_usd = excluded.in_usd, out_usd = excluded.out_usd, updated_at = now();
  perform public.ai_audit('price', jsonb_build_object('provider', p_provider, 'model', p_model, 'in', p_in, 'out', p_out));
end $$;
create or replace function public.ai_save_user_limit(p_user uuid, p_day int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_day is null then delete from public.ai_user_limits where user_id = p_user;
  else insert into public.ai_user_limits (user_id, day_requests) values (p_user, p_day) on conflict (user_id) do update set day_requests = excluded.day_requests, updated_at = now(); end if;
  perform public.ai_audit('user_limit', jsonb_build_object('user', p_user, 'day', p_day));
end $$;
create or replace function public.ai_review_done(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  update public.ai_reviews set status = 'done', done_by = auth.uid(), done_at = now() where id = p_id and status = 'open';
end $$;

/* real figures only */
create or replace function public.ai_overview(p_days int default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n int := least(greatest(coalesce(p_days, 30), 1), 366); f timestamptz := date_trunc('day', now()) - make_interval(days => n - 1);
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'usage', (select jsonb_build_object('calls', count(*), 'interactive', count(*) filter (where mode = 'interactive'), 'autonomous', count(*) filter (where mode = 'autonomous'), 'failed', count(*) filter (where not ok),
        'tokens_in', coalesce(sum(tokens_in), 0), 'tokens_out', coalesce(sum(tokens_out), 0), 'usd', coalesce(sum(cost_usd), 0), 'unpriced', count(*) filter (where cost_usd is null and tokens_in + tokens_out > 0), 'avg_ms', coalesce(round(avg(ms) filter (where ok)), 0)) from public.ai_usage where created_at >= f),
    'chat', (select jsonb_build_object('questions', count(*) filter (where role = 'user'), 'direct', count(*) filter (where role = 'user' and direct)) from public.ai_messages where created_at >= f),
    'events', (select jsonb_build_object('done', count(*) filter (where status = 'done' and created_at >= f), 'pending', count(*) filter (where status in ('pending', 'processing')), 'failed', count(*) filter (where status = 'failed')) from public.system_events),
    'alerts', (select jsonb_build_object('created', count(*) filter (where created_at >= f), 'open', count(*) filter (where status = 'open')) from public.ai_alerts),
    'approvals', (select count(*) from public.ai_approvals where status = 'pending' and expires_at > now()),
    'reviews', (select count(*) from public.ai_reviews where status = 'open') + (select count(*) from public.booking_requests where status = 'review'),
    'days', (select jsonb_agg(jsonb_build_object('day', to_char(g.d, 'YYYY-MM-DD'), 'calls', coalesce(u.c, 0), 'tokens', coalesce(u.t, 0), 'usd', coalesce(u.usd, 0)) order by g.d) from generate_series(f, date_trunc('day', now()), interval '1 day') g(d)
        left join (select date_trunc('day', created_at) as d, count(*) as c, sum(tokens_in + tokens_out) as t, sum(cost_usd) as usd from public.ai_usage where created_at >= f group by 1) u on u.d = g.d),
    'modules', (select coalesce(jsonb_agg(x order by x.tokens desc), '[]') from (select module, count(*) as calls, sum(tokens_in + tokens_out) as tokens, sum(cost_usd) as usd from public.ai_usage where created_at >= f group by module) x),
    'models', (select coalesce(jsonb_agg(x order by x.tokens desc), '[]') from (select provider, model, count(*) as calls, count(*) filter (where not ok) as failed, sum(tokens_in + tokens_out) as tokens, sum(cost_usd) as usd from public.ai_usage where created_at >= f group by 1, 2) x),
    'users', (select coalesce(jsonb_agg(x order by x.tokens desc), '[]') from (select u.user_id, coalesce(max(a.name), 'Admin') as name, count(*) as calls, sum(u.tokens_in + u.tokens_out) as tokens, sum(u.cost_usd) as usd from public.ai_usage u left join public.agents a on a.user_id = u.user_id where u.created_at >= f and u.user_id is not null group by u.user_id limit 50) x),
    'month', (select jsonb_build_object('tokens', coalesce(sum(tokens_in + tokens_out), 0), 'usd', coalesce(sum(cost_usd), 0)) from public.ai_usage where created_at >= date_trunc('month', now())));
end $$;
/* who talks to the assistant and how much; never what was said */
create or replace function public.ai_conversation_list() returns table (id uuid, name text, messages bigint, tokens bigint, usd numeric, created_at timestamptz, updated_at timestamptz) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  return query select c.id, coalesce((select a.name from public.agents a where a.user_id = c.user_id limit 1), 'Admin'), (select count(*) from public.ai_messages m where m.conversation_id = c.id),
      (select coalesce(sum(u.tokens_in + u.tokens_out), 0)::bigint from public.ai_usage u where u.conversation_id = c.id), (select sum(u.cost_usd) from public.ai_usage u where u.conversation_id = c.id), c.created_at, c.updated_at
    from public.ai_conversations c order by c.updated_at desc limit 200;
end $$;

-- ---------- events ----------
/* An event must never stop the business action itself. */
create or replace function public.ai_emit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_table_name = 'delegations' then
      if new.proposal_status is distinct from old.proposal_status and new.proposal_status in ('pending', 'approved', 'rejected') then
        perform public.emit_event(case new.proposal_status when 'pending' then 'proposal.submitted' when 'approved' then 'proposal.approved' else 'proposal.rejected' end, 'delegation', new.id, 'proposal:' || new.id || ':' || new.proposal_status || ':' || clock_timestamp());
      end if;
    elsif tg_table_name = 'delegation_docs' then
      if new.status = 'issued' and (tg_op = 'INSERT' or old.status is distinct from 'issued' or old.data is distinct from new.data) then
        perform public.emit_event('contract.issued', 'delegation', new.delegation_id, 'contract:' || new.delegation_id || ':' || clock_timestamp());
      end if;
    elsif tg_table_name = 'bookings' then
      if tg_op = 'INSERT' then perform public.emit_event('booking.created', 'booking', new.id, 'booking:' || new.id);
      elsif new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then perform public.emit_event('payment.verified', 'booking', new.id, 'paid:' || new.id || ':' || clock_timestamp()); end if;
    elsif tg_table_name = 'properties' then
      perform public.emit_event('property.created', 'property', new.id, 'property:' || new.id);
    end if;
  exception when others then raise warning 'ai_emit %: %', tg_table_name, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists ai_emit_delegations on public.delegations;
create trigger ai_emit_delegations after update of proposal_status on public.delegations for each row execute function public.ai_emit();
drop trigger if exists ai_emit_docs on public.delegation_docs;
create trigger ai_emit_docs after insert or update on public.delegation_docs for each row execute function public.ai_emit();
drop trigger if exists ai_emit_bookings on public.bookings;
create trigger ai_emit_bookings after insert or update of payment_status on public.bookings for each row execute function public.ai_emit();
drop trigger if exists ai_emit_properties on public.properties;
create trigger ai_emit_properties after insert on public.properties for each row execute function public.ai_emit();

/* Only the admin (or the functions send_proposal / decide_proposal) may change the decision about a proposal. */
create or replace function public.guard_proposal() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if tg_op = 'INSERT' then new.proposal_status := 'none'; new.proposal_sent_at := null; new.proposal_decided_at := null;
    elsif new.proposal_status is distinct from old.proposal_status or new.proposal_decided_at is distinct from old.proposal_decided_at or new.agent_id is distinct from old.agent_id then raise exception 'NOT_ALLOWED'; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_proposal on public.delegations;
create trigger guard_proposal before insert or update on public.delegations for each row execute function public.guard_proposal();

/* facts for the checks: no names or contacts of the client */
create or replace function public.proposal_facts(p_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'name', d.name, 'arrival', d.arrival, 'departure', d.departure, 'guests', d.total_guests, 'rooms', d.rooms_required, 'budget_minor', d.budget_minor, 'status', d.proposal_status,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('title', p.title, 'property', p.id, 'check_in', i.check_in, 'check_out', i.check_out, 'units', i.units, 'guests', i.guests, 'bedrooms', p.bedrooms, 'max_guests', p.max_guests, 'price', p.numeric_price,
        'offered', p.archived_at is null and coalesce(p.visible_agents, true), 'free', public.request_dates_free(p.id, i.check_in, i.check_out)) order by i.created_at), '[]') from public.delegation_items i join public.properties p on p.id = i.property_id where i.delegation_id = d.id and i.status <> 'removed'))
  from public.delegations d where d.id = p_id;
$$;

/* fix31's worker_claim, now also for proposals and contracts */
create or replace function public.worker_claim(p_key text, p_limit int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  perform public.worker_check(p_key);
  perform public.expire_offers();
  update public.system_events set status = 'done', result = 'recorded', finished_at = now()
   where status = 'pending' and type not in ('booking.request.created', 'vendor.email.received', 'proposal.submitted', 'contract.issued');
  with next as (
    select id from public.system_events
     where next_run_at <= now() and (status = 'pending' or (status = 'processing' and locked_at < now() - interval '5 minutes'))
     order by (type = 'booking.request.created') desc, created_at limit least(greatest(coalesce(p_limit, 10), 1), 25) for update skip locked
  ), got as (
    update public.system_events e set status = 'processing', attempts = e.attempts + 1, locked_at = now() from next where e.id = next.id returning e.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'type', g.type, 'attempts', g.attempts, 'entity_id', g.entity_id,
    'request', case when r.id is not null then jsonb_build_object('id', r.id, 'reference', r.reference, 'status', r.status, 'check_in', r.check_in, 'check_out', r.check_out, 'guests', r.guests) end,
    'property', case when p.id is not null then jsonb_build_object('id', p.id, 'title', p.title, 'bedrooms', p.bedrooms, 'bathrooms', p.bathrooms, 'vendor_code', p.vendor_code) end,
    'mailed', exists (select 1 from public.vendor_messages m where m.request_id = r.id and m.direction = 'out'),
    'message', case when g.type = 'vendor.email.received' then (select jsonb_build_object('id', m.id, 'subject', m.subject, 'body', m.body, 'trusted', m.trusted) from public.vendor_messages m where m.id = (g.payload ->> 'message')::uuid) end,
    'proposal', case when g.entity = 'delegation' then public.proposal_facts(g.entity_id) end,
    'contract', case when g.type = 'contract.issued' then (select x.data from public.delegation_docs x where x.delegation_id = g.entity_id) end
  ) order by g.created_at), '[]') into v
  from got g left join public.booking_requests r on g.entity = 'booking_request' and r.id = g.entity_id left join public.properties p on p.id = r.property_id;
  return v;
end $$;
create or replace function public.worker_ai_config(p_key text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.worker_check(p_key);
  return jsonb_build_object('config', public.ai_conf(), 'modules', (select coalesce(jsonb_object_agg(key, model), '{}') from public.ai_modules where public.ai_on('autonomous', null) and public.ai_on(key, null) and public.ai_over_budget(key) = ''));
end $$;
create or replace function public.worker_save_review(p_key text, p_kind text, p_entity uuid, p_title text, p_checks jsonb, p_summary text, p_by_ai boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.worker_check(p_key);
  insert into public.ai_reviews (kind, entity_id, title, checks, summary, by_ai) values (p_kind, p_entity, left(p_title, 200), coalesce(p_checks, '[]'), left(coalesce(p_summary, ''), 2000), coalesce(p_by_ai, false))
  on conflict (kind, entity_id) do update set title = excluded.title, checks = excluded.checks, summary = excluded.summary, by_ai = excluded.by_ai, status = 'open', done_by = null, done_at = null, created_at = now();
  if p_kind = 'vendor_reply' then perform public.notify(null, 'admins', 'New mail from an owner: ' || left(p_title, 120), left(p_summary, 200), '/admin/ai?tab=review'); end if;
end $$;

-- ---------- monitoring (plain queries, no AI) ----------
/* One alert per case. It is told once, closes itself when the case is solved, and can come back. */
create or replace function public.ai_monitor() returns int language plpgsql security definer set search_path = public as $$
declare c jsonb := public.ai_conf(); v jsonb; r record; n int := 0; pct numeric;
begin
  delete from public.ai_conversations where updated_at < now() - make_interval(days => (c ->> 'keep_days')::int); -- retention: chats only
  update public.ai_approvals set status = 'expired' where status = 'pending' and expires_at <= now();
  if not public.ai_on('proactive', null) then return 0; end if;
  select greatest(sum(tokens_in + tokens_out)::numeric / nullif((c ->> 'month_tokens')::numeric, 0), sum(cost_usd) / nullif((c ->> 'month_usd')::numeric, 0)) * 100 into pct from public.ai_usage where created_at >= date_trunc('month', now());

  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (
    select null::uuid as user_id, 'vendor_silent' as kind, 'vendor_silent:' || q.id as dedupe, 'No answer from the owner: ' || q.property_title as title, q.reference || ', asked more than ' || (c ->> 'vendor_silent_h') || ' h ago' as body, '/admin/booking-requests' as link
      from public.booking_requests q where q.status = 'awaiting_vendor' and (select max(m.created_at) from public.vendor_messages m where m.request_id = q.id) < now() - make_interval(hours => (c ->> 'vendor_silent_h')::int)
    union all select null, 'review_waiting', 'review_waiting:' || q.id, 'Reply to check: ' || q.property_title, q.reference || '. ' || q.review_reason, '/admin/booking-requests' from public.booking_requests q where q.status = 'review' and q.updated_at < now() - interval '2 hours'
    union all select null, 'proposal_waiting', 'proposal_waiting:' || d.id, 'Proposal waits for approval: ' || d.name, '', '/admin/proposals' from public.delegations d where d.proposal_status = 'pending' and d.proposal_sent_at < now() - make_interval(hours => (c ->> 'proposal_wait_h')::int)
    union all select null, 'event_failed', 'event_failed:' || e.id, 'Automatic step failed: ' || e.type, coalesce(e.last_error, ''), '/admin/ai?tab=events' from public.system_events e where e.status = 'failed'
    union all select null, 'queue_stuck', 'queue_stuck', 'The automatic steps are not running', count(*) || ' waiting', '/admin/ai?tab=events' from public.system_events e where e.status = 'pending' and e.type in ('booking.request.created', 'vendor.email.received') and e.attempts = 0 and e.created_at < now() - interval '20 minutes' having count(*) > 0
    union all select null, 'payment_due', 'payment_due:' || b.id, 'Payment open: ' || b.reference, 'Due ' || to_char(b.payment_deadline, 'DD.MM.YYYY'), '/admin/bookings' from public.bookings b where b.status = 'Confirmed' and coalesce(b.payment_status, 'awaiting') <> 'paid' and b.payment_deadline <= current_date + 2
    union all select null, 'two_offers', 'two_offers:' || q.property_id, 'Two open offers for the same dates: ' || min(q.property_title), 'Only the first acceptance counts', '/admin/booking-requests' from public.booking_requests q
      where q.status = 'offered' and exists (select 1 from public.booking_requests o where o.property_id = q.property_id and o.id <> q.id and o.status = 'offered' and daterange(o.check_in, o.check_out) && daterange(q.check_in, q.check_out)) group by q.property_id
    union all select null, 'property_gaps', 'property_gaps', 'Properties with missing details', count(*) || ' properties without price, bedrooms or photo', '/admin' from public.properties p
      where p.archived_at is null and coalesce(p.visible_agents, true) and (coalesce(p.numeric_price, 0) <= 0 or (coalesce(p.bedrooms, 0) <= 0 and p.title !~* 'studio') or not exists (select 1 from public.property_images i where i.property_id = p.id)) having count(*) > 0
    union all select null, 'ai_budget', 'ai_budget:' || to_char(now(), 'YYYY-MM'), 'AI budget of this month', round(pct) || '% is used', '/admin/ai?tab=usage' where pct >= (c ->> 'alert_pct')::numeric
    -- for the agent
    union all select a.user_id, 'offer_soon', 'offer_soon:' || q.id || ':' || q.offer_expires_at, 'Offer ends soon: ' || q.property_title, 'Until ' || to_char(q.offer_expires_at at time zone 'Europe/Zurich', 'DD.MM. HH24:MI'), '/agent/bookings' from public.booking_requests q join public.agents a on a.id = q.agent_id
      where q.status = 'offered' and q.offer_expires_at > now() and q.offer_expires_at < now() + make_interval(hours => (c ->> 'offer_soon_h')::int)
    union all select a.user_id, 'request_missing', 'request_missing:' || d.id, 'Approved, but nothing requested yet: ' || d.name, 'Send the booking requests to get offers', '/agent/delegations/' || d.id from public.delegations d join public.agents a on a.id = d.agent_id
      where d.proposal_status = 'approved' and d.proposal_decided_at < now() - interval '24 hours' and coalesce(d.departure, current_date) >= current_date and not exists (select 1 from public.booking_requests q where q.delegation_id = d.id) and not exists (select 1 from public.bookings b where b.delegation_id = d.id)
    union all select a.user_id, 'proposal_open', 'proposal_open:' || d.id, 'Proposal not submitted yet: ' || d.name, 'Arrival ' || to_char(d.arrival, 'DD.MM.YYYY'), '/agent/delegations/' || d.id from public.delegations d join public.agents a on a.id = d.agent_id
      where d.proposal_status = 'none' and d.status = 'Active' and d.arrival between current_date and current_date + 21 and d.created_at < now() - interval '3 days' and exists (select 1 from public.delegation_items i where i.delegation_id = d.id and i.status = 'selected')
    union all select a.user_id, 'payment_due', 'my_payment_due:' || b.id, 'Payment due: ' || b.reference, 'By ' || to_char(b.payment_deadline, 'DD.MM.YYYY'), '/agent/bookings' from public.bookings b join public.agents a on a.id = b.agent_id
      where b.status = 'Confirmed' and coalesce(b.payment_status, 'awaiting') <> 'paid' and b.payment_deadline <= current_date + 3
  ) x;

  for r in with cur as (select * from jsonb_to_recordset(v) as t(user_id uuid, kind text, dedupe text, title text, body text, link text) where t.dedupe is not null),
    up as (insert into public.ai_alerts (user_id, kind, dedupe, title, body, link) select user_id, kind, dedupe, left(title, 200), left(body, 300), link from cur
           on conflict (dedupe) do update set status = 'open', title = excluded.title, body = excluded.body, created_at = now(), closed_at = null where ai_alerts.status = 'closed' returning *)
    select * from up loop
    n := n + 1;
    if r.user_id is not null then perform public.notify(r.user_id, null, r.title, r.body, r.link); else perform public.notify(null, 'admins', r.title, r.body, r.link); end if;
  end loop;
  update public.ai_alerts a set status = 'closed', closed_at = now() where a.status <> 'closed' and not exists (select 1 from jsonb_to_recordset(v) as t(dedupe text) where t.dedupe = a.dedupe);
  return n;
end $$;

-- ---------- who may call what ----------
do $$ declare f text; begin
  foreach f in array array['ai_role()', 'ai_conf()', 'ai_on(text, text)', 'ai_cost(text, text, bigint, bigint)', 'ai_over_budget(text)', 'ai_own_conversation(uuid)', 'ai_audit(text, jsonb)', 'ai_emit()', 'proposal_facts(uuid)', 'ai_monitor()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['ai_begin(text, uuid, text, boolean, text)', 'ai_finish(text, uuid, text, jsonb, uuid, text, boolean)', 'ai_log_tool(text, uuid, text, jsonb, boolean, int, text)', 'ai_propose(text, uuid, text, text, jsonb, jsonb)',
    'ai_take_approval(text, uuid)', 'ai_done_approval(text, uuid, boolean, text)', 'ai_reject(uuid)', 'ai_dismiss_alert(uuid)', 'ai_state()', 'ai_save_settings(jsonb)', 'ai_save_module(text, boolean, text[], text, bigint)',
    'ai_save_price(text, text, numeric, numeric)', 'ai_save_user_limit(uuid, int)', 'ai_review_done(uuid)', 'ai_overview(int)', 'ai_conversation_list()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['ai_log_usage(text, jsonb)', 'worker_ai_log(text, jsonb)', 'worker_claim(text, int)', 'worker_ai_config(text)', 'worker_save_review(text, text, uuid, text, jsonb, text, boolean)'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('rebook-ai-monitor', '*/15 * * * *', 'select public.ai_monitor()');
exception when others then raise notice 'pg_cron is not available (%): the monitor does not run by itself', sqlerrm;
end $$;

notify pgrst, 'reload schema';
select 'fix33 applied' as status;
