begin;
alter table public.watch_rooms
  add column invited_by uuid references public.profiles on delete cascade,
  add column invite_status text check(invite_status in ('pending','accepted','declined'));

-- A single room revision orders source changes, playback and invitation decisions.
create or replace function public.set_watch_state(space uuid, expected integer, source text, seconds double precision, active boolean)
returns public.watch_rooms language plpgsql security definer set search_path='' as $$
declare current public.watch_rooms; result public.watch_rooms;
begin
  perform 1 from public.workspace_members where user_id=auth.uid() and workspace_id=space for key share;
  if not found then raise exception 'Workspace unavailable'; end if;
  insert into public.watch_rooms(workspace_id) values(space) on conflict do nothing;
  select * into current from public.watch_rooms where workspace_id=space for update;
  if current.revision<>expected then raise exception 'Playback changed on the other device. Try again.'; end if;
  if active and (current.media<>source or current.invite_status is distinct from 'accepted')
    then raise exception 'Your partner needs to accept the watch invite first'; end if;
  if current.media=source and current.invite_status='pending' and current.updated_at>clock_timestamp()-interval '10 minutes'
    then raise exception 'Waiting for your partner to respond'; end if;
  update public.watch_rooms set media=source,position=seconds,playing=active,revision=revision+1,updated_at=clock_timestamp(),
    invited_by=case when current.media=source and current.invite_status<>'pending' then current.invited_by end,
    invite_status=case when current.media=source and current.invite_status<>'pending' then current.invite_status end
  where workspace_id=space returning * into result;
  return result;
end $$;

create function public.watch_invite(space uuid, expected integer, action text, seconds double precision default 0)
returns public.watch_rooms language plpgsql security definer set search_path='' as $$
declare current public.watch_rooms; result public.watch_rooms;
begin
  perform 1 from public.workspace_members where user_id=auth.uid() and workspace_id=space for key share;
  if not found then raise exception 'Workspace unavailable'; end if;
  select * into current from public.watch_rooms where workspace_id=space for update;
  if not found or current.revision<>expected or current.media='' then raise exception 'The watch room changed. Try again.'; end if;
  if action='request' then
    if current.invite_status='accepted' or
      (current.invite_status='pending' and current.updated_at>clock_timestamp()-interval '10 minutes')
      then raise exception 'This video already has a watch invite'; end if;
    update public.watch_rooms set invite_status='pending',invited_by=auth.uid(),position=seconds,playing=false,
      revision=revision+1,updated_at=clock_timestamp() where workspace_id=space returning * into result;
  elsif action in ('accept','decline') then
    if current.invite_status is distinct from 'pending' or current.invited_by=auth.uid() or
      current.updated_at<=clock_timestamp()-interval '10 minutes'
      then raise exception 'This watch invite is unavailable'; end if;
    update public.watch_rooms set invite_status=case when action='accept' then 'accepted' else 'declined' end,
      playing=(action='accept'),revision=revision+1,updated_at=clock_timestamp()
      where workspace_id=space returning * into result;
  else
    raise exception 'Unknown watch invitation action';
  end if;
  return result;
end $$;
revoke all on function public.watch_invite(uuid,integer,text,double precision) from public,anon;
grant execute on function public.watch_invite(uuid,integer,text,double precision) to authenticated;
commit;
