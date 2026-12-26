begin;

create function public.pause_room_for_tab_share() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.watch_rooms
  set position=case when playing and (
    media ~ '^(local:|https://www\.youtube\.com/watch\?)'
    or media ~* '\.(mp4|m4v|webm|ogg|ogv|m3u8)([?#]|$)'
  ) then least(864000,position+greatest(0,extract(epoch from clock_timestamp()-updated_at)))
    else position end,
    updated_at=case when playing then clock_timestamp() else updated_at end,
    revision=revision+1,playing=false
  where workspace_id=new.workspace_id;
  return null;
end $$;

create function public.prevent_room_play_during_share() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from public.tab_shares where workspace_id=new.workspace_id
    and status='accepted' and expires_at>clock_timestamp())
    then raise exception 'Stop tab sharing before starting room playback'; end if;
  return new;
end $$;

revoke all on function public.pause_room_for_tab_share(),public.prevent_room_play_during_share() from public,anon,authenticated;

create trigger tab_share_pauses_room after update of status on public.tab_shares for each row
when(old.status is distinct from new.status and new.status='accepted')
execute function public.pause_room_for_tab_share();

create trigger room_play_requires_idle_tab_share before insert or update on public.watch_rooms for each row
when(new.playing) execute function public.prevent_room_play_during_share();

-- Reconcile sessions started before this migration.
update public.watch_rooms room
set position=case when room.media ~ '^(local:|https://www\.youtube\.com/watch\?)'
    or room.media ~* '\.(mp4|m4v|webm|ogg|ogv|m3u8)([?#]|$)'
  then least(864000,room.position+greatest(0,extract(epoch from clock_timestamp()-room.updated_at)))
  else room.position end,
  updated_at=clock_timestamp(),revision=room.revision+1,playing=false
where room.playing and exists(select from public.tab_shares share where share.workspace_id=room.workspace_id
  and share.status='accepted' and share.expires_at>clock_timestamp());
commit;
