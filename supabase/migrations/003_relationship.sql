begin;
create table public.relationship_entries (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles on delete cascade,
  workspace_id uuid references public.workspaces on delete cascade,
  kind text not null check(kind in ('memory','jar','letter','countdown','bucket','mood','cycle')),
  title text not null check(length(trim(title)) between 1 and 120),
  body text not null default '' check(length(body)<=2000),
  day date,
  end_day date check(end_day is null or (day is not null and end_day>=day)),
  unlock_at timestamptz,
  photo text check(photo is null or (kind='memory' and length(photo)<=40000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  color text not null default 'pink' check(color in ('pink','mint','blue','peach','lavender')),
  favorite boolean not null default false,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  check(kind<>'cycle' or (workspace_id is null and day is not null and end_day is not null)),
  check(kind<>'countdown' or day is not null),
  check(kind not in ('countdown','bucket') or workspace_id is not null)
);
create index relationship_owner_kind on public.relationship_entries(owner,kind,created_at desc);
create index relationship_space_kind on public.relationship_entries(workspace_id,kind,created_at desc);
alter table public.relationship_entries enable row level security;
revoke all on public.relationship_entries from public,anon,authenticated;
grant select,delete on public.relationship_entries to authenticated;
grant insert(workspace_id,kind,title,body,day,end_day,unlock_at,photo,color) on public.relationship_entries to authenticated;
grant update(workspace_id,favorite) on public.relationship_entries to authenticated;
create policy relationship_read on public.relationship_entries for select to authenticated
using (owner=auth.uid() or (
  workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid())
  and (unlock_at is null or unlock_at<=statement_timestamp())
));
create policy relationship_create on public.relationship_entries for insert to authenticated
with check (owner=auth.uid() and (workspace_id is null or
  workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid())));
create policy relationship_change on public.relationship_entries for update to authenticated
using (owner=auth.uid()) with check (owner=auth.uid() and (workspace_id is null or
  workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid())));
create policy relationship_remove on public.relationship_entries for delete to authenticated using(owner=auth.uid());

create function public.complete_bucket(entry uuid, done boolean) returns void language sql security definer set search_path='' as $$
 update public.relationship_entries set completed=done where id=entry and kind='bucket'
 and workspace_id in (select workspace_id from public.workspace_members where user_id=auth.uid())
$$;
revoke all on function public.complete_bucket(uuid,boolean) from public,anon;
grant execute on function public.complete_bucket(uuid,boolean) to authenticated;

create table public.question_answers (
 workspace_id uuid not null references public.workspaces on delete cascade,
 owner uuid not null default auth.uid() references public.profiles on delete cascade,
 day date not null default (now() at time zone 'utc')::date,
 body text not null check(length(trim(body)) between 1 and 1000),
 primary key(workspace_id,owner,day)
);
alter table public.question_answers enable row level security;
revoke all on public.question_answers from public,anon,authenticated;
grant select on public.question_answers to authenticated;
grant insert(workspace_id,body) on public.question_answers to authenticated;
create policy own_answer on public.question_answers for select to authenticated
using(owner=auth.uid() and workspace_id in(select workspace_id from public.workspace_members where user_id=auth.uid()));
create policy new_answer on public.question_answers for insert to authenticated
with check(owner=auth.uid() and workspace_id in(select workspace_id from public.workspace_members where user_id=auth.uid()));
create function public.revealed_answers(space uuid) returns table(owner uuid,day date,body text)
language sql stable security definer set search_path='' as $$
 select a.owner,a.day,a.body from public.question_answers a
 where a.workspace_id=space
 and exists(select from public.workspace_members where user_id=auth.uid() and workspace_id=space)
 and (a.owner=auth.uid() or exists(
   select from public.question_answers mine where mine.owner=auth.uid() and mine.workspace_id=space and mine.day=a.day
 )) order by a.day desc limit 120
$$;
revoke all on function public.revealed_answers(uuid) from public,anon;
grant execute on function public.revealed_answers(uuid) to authenticated;
create policy relationship_workspace_events on realtime.messages for select to authenticated
using (extension='broadcast' and exists(
  select from public.workspace_members where user_id=auth.uid() and realtime.topic() in(
    'core:relationship_entries:' || workspace_id, 'core:question_answers:' || workspace_id
  )
));
create trigger answer_changed after insert on public.question_answers
for each row execute function public.notify_core_change();
create trigger shared_entry_added after insert on public.relationship_entries
for each row when (new.workspace_id is not null) execute function public.notify_core_change();
create trigger shared_entry_updated after update on public.relationship_entries
for each row when (new.workspace_id is not null or old.workspace_id is not null) execute function public.notify_core_change();
create trigger shared_entry_removed after delete on public.relationship_entries
for each row when (old.workspace_id is not null) execute function public.notify_core_change();
commit;
