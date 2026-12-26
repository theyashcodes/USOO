begin;

-- Keep an accepted watch session active when switching to the next video or queue item.
-- Reset invitation state only when the room is explicitly closed (source = '').
create or replace function public.set_watch_state(
  space uuid,
  expected integer,
  source text,
  seconds double precision,
  active boolean
)
returns public.watch_rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  current public.watch_rooms;
  result public.watch_rooms;
  keep_accepted boolean;
begin
  perform 1 from public.workspace_members where user_id = auth.uid() and workspace_id = space for key share;
  if not found then
    raise exception 'Workspace unavailable';
  end if;

  insert into public.watch_rooms(workspace_id) values (space) on conflict do nothing;
  select * into current from public.watch_rooms where workspace_id = space for update;

  if current.revision <> expected then
    raise exception 'Playback changed on the other device. Try again.';
  end if;

  keep_accepted := source ~ '^https://www\.youtube\.com/watch\?'
    and current.media ~ '^https://www\.youtube\.com/watch\?'
    and current.invite_status = 'accepted';

  if active and not keep_accepted and (current.media <> source or current.invite_status is distinct from 'accepted') then
    raise exception 'Your partner needs to accept the watch invite first';
  end if;

  if current.media = source and current.invite_status = 'pending' and current.updated_at > clock_timestamp() - interval '10 minutes' then
    raise exception 'Waiting for your partner to respond';
  end if;

  update public.watch_rooms
  set
    media = source,
    position = seconds,
    playing = active,
    revision = revision + 1,
    updated_at = clock_timestamp(),
    invited_by = case
      when source <> '' and (keep_accepted or (current.media = source and current.invite_status <> 'pending'))
        then current.invited_by
      else null
    end,
    invite_status = case
      when source <> '' and (keep_accepted or (current.media = source and current.invite_status <> 'pending'))
        then current.invite_status
      else null
    end
  where workspace_id = space
  returning * into result;

  return result;
end $$;

commit;
