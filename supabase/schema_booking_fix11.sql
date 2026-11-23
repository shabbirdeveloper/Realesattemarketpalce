-- fix11: Proposal approval workflow
-- Agent sends proposal -> admin approves/rejects -> agent can generate quotation.

alter table public.delegations
  add column if not exists proposal_status text not null default 'none',
  add column if not exists proposal_sent_at timestamptz,
  add column if not exists proposal_decided_at timestamptz,
  add column if not exists proposal_note text;

do $$ begin
  alter table public.delegations add constraint delegations_proposal_status_chk
    check (proposal_status in ('none','pending','approved','rejected'));
exception when duplicate_object then null; end $$;

-- Agent sends the proposal to admin
create or replace function public.send_proposal(p_delegation uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_d record;
  v_agent text;
begin
  select * into v_d from public.delegations where id = p_delegation;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (public.is_admin() or v_d.agent_id = public.current_agent_id()) then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.delegation_items
                 where delegation_id = p_delegation and status = 'selected') then
    raise exception 'EMPTY_BASKET';
  end if;

  update public.delegations
     set proposal_status = 'pending',
         proposal_sent_at = now(),
         proposal_decided_at = null,
         proposal_note = null
   where id = p_delegation;

  select name into v_agent from public.agents where id = v_d.agent_id;

  perform public.notify(
    null, 'admins',
    'Proposal received: ' || v_d.name,
    coalesce(v_agent, 'An agent') || ' sent a proposal for approval.',
    '/admin/proposals');

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'send_proposal', 'delegation', p_delegation::text,
          jsonb_build_object('name', v_d.name));
end $$;

-- Admin approves or rejects
create or replace function public.decide_proposal(
  p_delegation uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_d record;
  v_user uuid;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;

  select * into v_d from public.delegations where id = p_delegation;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_d.proposal_status <> 'pending' then raise exception 'NOT_PENDING'; end if;

  update public.delegations
     set proposal_status = case when p_approve then 'approved' else 'rejected' end,
         proposal_decided_at = now(),
         proposal_note = p_note
   where id = p_delegation;

  select user_id into v_user from public.agents where id = v_d.agent_id;
  if v_user is not null then
    perform public.notify(
      v_user, null,
      case when p_approve
        then 'Proposal approved: ' || v_d.name
        else 'Proposal rejected: ' || v_d.name end,
      case when p_approve
        then 'You can now generate the quotation.'
        else coalesce(p_note, 'Please review and send again.') end,
      '/agent/delegations/' || p_delegation);
  end if;

  insert into public.audit_logs(actor, action, entity, entity_id, detail)
  values (auth.uid(), 'decide_proposal', 'delegation', p_delegation::text,
          jsonb_build_object('approved', p_approve, 'note', p_note));
end $$;

grant execute on function public.send_proposal(uuid) to authenticated;
grant execute on function public.decide_proposal(uuid, boolean, text) to authenticated;
