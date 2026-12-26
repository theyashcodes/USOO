begin;

create table public.tab_shares (
  workspace_id uuid primary key references public.workspaces on delete cascade,
  id uuid not null unique,
  host uuid not null references public.profiles on delete cascade,
  viewer uuid references public.profiles on delete cascade,
  status text not null check (status in ('pending','accepted','declined')),
  offer text check (length(offer)<=32000),
  answer text check (length(answer)<=32000),
  connected boolean not null default false,
  expires_at timestamptz not null
);
alter table public.tab_shares enable row level security;
revoke all on public.tab_shares from public,anon,authenticated;
grant select on public.tab_shares to authenticated;
create policy tab_share_members on public.tab_shares for select to authenticated using (
  expires_at>statement_timestamp() and (
    host=auth.uid() or viewer=auth.uid() or status='pending'
  ) and workspace_id in(select workspace_id from public.workspace_members where user_id=auth.uid())
);

create function public.change_tab_share(space uuid, session_id uuid, action text, description text default null)
returns void language plpgsql security definer set search_path='' as $$
declare current public.tab_shares;
begin
  perform 1 from public.workspace_members where user_id=auth.uid() and workspace_id=space for key share;
  if not found then raise exception 'Workspace unavailable'; end if;
  if action='invite' then
    insert into public.tab_shares(workspace_id,id,host,status,expires_at)
    values (space,session_id,auth.uid(),'pending',clock_timestamp()+interval '2 minutes')
    on conflict(workspace_id) do update set id=excluded.id,host=excluded.host,viewer=null,
      status='pending',offer=null,answer=null,connected=false,expires_at=excluded.expires_at
    where public.tab_shares.expires_at<=clock_timestamp() or public.tab_shares.status='declined';
    if not found then raise exception 'A tab share is already open'; end if;
    return;
  end if;

  select * into current from public.tab_shares where workspace_id=space and id=session_id for update;
  if action='end' then
    if found and (current.host=auth.uid() or current.viewer=auth.uid()) then
      delete from public.tab_shares where workspace_id=space and id=session_id;
    end if;
    return;
  end if;
  if not found or current.expires_at<=clock_timestamp() then raise exception 'This tab share has expired'; end if;

  if action in ('accept','decline') and current.host<>auth.uid() and current.status='pending' then
    update public.tab_shares set viewer=auth.uid(), status=case when action='accept' then 'accepted' else 'declined' end,
      expires_at=clock_timestamp()+case when action='accept' then interval '1 minute' else interval '2 minutes' end
    where workspace_id=space and id=session_id;
  elsif action='offer' and current.host=auth.uid() and current.status='accepted' and not current.connected and current.answer is null and current.offer is null and length(description)>0 then
    update public.tab_shares set offer=description where workspace_id=space and id=session_id;
  elsif action='answer' and current.viewer=auth.uid() and current.status='accepted' and current.offer is not null and current.answer is null and length(description)>0 then
    update public.tab_shares set answer=description,offer=null where workspace_id=space and id=session_id;
  elsif action='connected' and current.host=auth.uid() and current.status='accepted' and current.answer is not null then
    update public.tab_shares set answer=null,connected=true,expires_at=clock_timestamp()+interval '2 hours' where workspace_id=space and id=session_id;
  else
    raise exception 'This tab sharing action is unavailable';
  end if;
end $$;
revoke all on function public.change_tab_share(uuid,uuid,text,text) from public,anon;
grant execute on function public.change_tab_share(uuid,uuid,text,text) to authenticated;

create policy tab_share_events on realtime.messages for select to authenticated using (
  extension='broadcast' and exists(
    select from public.workspace_members where user_id=auth.uid()
      and realtime.topic()='core:tab_shares:' || workspace_id
  )
);
create trigger tab_share_changed after insert or update or delete on public.tab_shares
for each row execute function public.notify_core_change();
commit;
