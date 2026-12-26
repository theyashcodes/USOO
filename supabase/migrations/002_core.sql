begin;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  sender uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('chat','room','nudge')),
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index message_feed on public.messages(workspace_id, kind, created_at desc, id desc);
create index message_rate on public.messages(sender, kind, created_at desc);

create table public.watch_rooms (
  workspace_id uuid primary key references public.workspaces on delete cascade,
  media text not null default '' check (length(media)<=2048),
  position double precision not null default 0 check (position between 0 and 864000),
  playing boolean not null default false,
  revision integer not null default 0,
  updated_at timestamptz not null default now()
);
create table public.watchlists (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  media text not null check (length(media) between 1 and 2048),
  created_at timestamptz not null default now()
);
create index watchlist_space on public.watchlists(workspace_id, created_at desc);

alter table public.messages enable row level security;
alter table public.watch_rooms enable row level security;
alter table public.watchlists enable row level security;
revoke all on public.messages, public.watch_rooms, public.watchlists from public, anon, authenticated;
grant select on public.messages, public.watch_rooms, public.watchlists to authenticated;
grant delete on public.messages, public.watchlists to authenticated;
grant insert(workspace_id,title,media) on public.watchlists to authenticated;

create policy read_messages on public.messages for select to authenticated
using (workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid()));
create policy delete_own_chat on public.messages for delete to authenticated
using (sender=auth.uid() and kind in ('chat','room') and workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid()));
create policy read_room on public.watch_rooms for select to authenticated
using (workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid()));
create policy shared_watchlist on public.watchlists for all to authenticated
using (workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid()))
with check (workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid()));

create function public.send_core_message(space uuid, category text, content text)
returns void language plpgsql security definer set search_path='' as $$
declare since timestamptz;
begin
  if category not in ('chat','room','nudge') or category is null then raise exception 'Unknown message category'; end if;
  perform 1 from public.workspace_members where user_id=auth.uid() and workspace_id=space for update;
  if not found then raise exception 'Workspace unavailable'; end if;
  since := clock_timestamp() - case when category='nudge' then interval '1 minute' else interval '10 seconds' end;
  if (select count(*) from public.messages where sender=auth.uid() and kind=category and created_at>since)
     >= (case when category='nudge' then 1 else 12 end) then
    raise exception 'Please wait before sending another message';
  end if;
  insert into public.messages(workspace_id,sender,kind,body) values(space,auth.uid(),category,trim(content));
end $$;

create function public.set_watch_state(space uuid, expected integer, source text, seconds double precision, active boolean)
returns public.watch_rooms language plpgsql security definer set search_path='' as $$
declare state public.watch_rooms;
begin
  perform 1 from public.workspace_members where user_id=auth.uid() and workspace_id=space for update;
  if not found then raise exception 'Workspace unavailable'; end if;
  insert into public.watch_rooms(workspace_id) values(space) on conflict do nothing;
  update public.watch_rooms set media=source,position=seconds,playing=active,revision=revision+1,updated_at=clock_timestamp()
  where workspace_id=space and revision=expected returning * into state;
  if not found then raise exception 'Playback changed on the other device. Try again.'; end if;
  return state;
end $$;
create function public.core_clock() returns timestamptz language sql stable set search_path='' as $$ select statement_timestamp() $$;
revoke all on function public.send_core_message(uuid,text,text), public.set_watch_state(uuid,integer,text,double precision,boolean), public.core_clock() from public,anon;
grant execute on function public.send_core_message(uuid,text,text), public.set_watch_state(uuid,integer,text,double precision,boolean), public.core_clock() to authenticated;

-- Send an invalidation only. Clients fetch content through table RLS.
create policy core_workspace_events on realtime.messages for select to authenticated
using (
 extension='broadcast' and exists (
   select 1 from public.workspace_members m
   where m.user_id=auth.uid() and realtime.topic() in (
     'core:messages:' || m.workspace_id, 'core:watch_rooms:' || m.workspace_id,
     'core:watchlists:' || m.workspace_id
   )
 )
);
create function public.notify_core_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send('{}'::jsonb,'changed',
   'core:' || tg_table_name || ':' || coalesce(new.workspace_id,old.workspace_id),true);
 return null;
end $$;
revoke all on function public.notify_core_change() from public,anon,authenticated;
create trigger message_changed after insert or delete on public.messages for each row execute function public.notify_core_change();
create trigger room_changed after insert or update or delete on public.watch_rooms for each row execute function public.notify_core_change();
create trigger watchlist_changed after insert or delete on public.watchlists for each row execute function public.notify_core_change();
commit;
