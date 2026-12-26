begin;

alter table public.tab_shares
  add column pause_requested_at timestamptz,
  add column pause_acknowledged_at timestamptz;

create function public.clear_tab_share_pause() returns trigger language plpgsql set search_path='' as $$
begin
  new.pause_requested_at=null;
  new.pause_acknowledged_at=null;
  return new;
end $$;
revoke all on function public.clear_tab_share_pause() from public,anon,authenticated;
create trigger tab_share_reset_pause before update of id on public.tab_shares
for each row when(old.id is distinct from new.id) execute function public.clear_tab_share_pause();

create function public.tab_share_pause(space uuid, session_id uuid, request_time timestamptz default null)
returns void language plpgsql security definer set search_path='' as $$
declare current public.tab_shares;
begin
  perform 1 from public.workspace_members where user_id=auth.uid() and workspace_id=space for key share;
  if not found then raise exception 'Workspace unavailable'; end if;

  select * into current from public.tab_shares where workspace_id=space and id=session_id for update;
  if not found or current.status<>'accepted' or not current.connected or current.expires_at<=clock_timestamp()
    then raise exception 'The tab share is no longer connected'; end if;

  if request_time is null and current.viewer=auth.uid() then
    if current.pause_requested_at>clock_timestamp()-interval '10 seconds'
      then raise exception 'Please wait before sending another pause request'; end if;
    update public.tab_shares set pause_requested_at=clock_timestamp(),pause_acknowledged_at=null
    where workspace_id=space and id=session_id;
  elsif request_time is not null and current.host=auth.uid() and current.pause_requested_at=request_time then
    update public.tab_shares set pause_acknowledged_at=clock_timestamp()
    where workspace_id=space and id=session_id and pause_acknowledged_at is null;
  else
    raise exception 'This pause request is unavailable';
  end if;
end $$;

revoke all on function public.tab_share_pause(uuid,uuid,timestamptz) from public,anon;
grant execute on function public.tab_share_pause(uuid,uuid,timestamptz) to authenticated;
commit;
