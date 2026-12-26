-- Empty disposable database only. The fixture records broadcast calls locally.
\ir postgres.sql
create schema realtime;
create table realtime.messages(extension text);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as 'select current_setting(''usoo.test_topic'',true)';
create function realtime.send(payload jsonb, event text, topic text, private boolean)
returns void language plpgsql as $$ begin
 if not private or payload <> '{}'::jsonb then raise exception 'Unsafe broadcast'; end if;
end $$;
\ir ../supabase/migrations/002_core.sql
insert into auth.users values ('00000000-0000-4000-8000-000000000004');
insert into profiles(id,display_name,terms_version) values ('00000000-0000-4000-8000-000000000004','Partner','foundation-1');
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select public.new_invite() as code \gset
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select public.accept_invite(:'code');
select set_config('usoo.test_space',(select id::text from workspaces),false);
select send_core_message(current_setting('usoo.test_space')::uuid,'chat','Hello');
select send_core_message(current_setting('usoo.test_space')::uuid,'nudge','Thinking of you');
select set_watch_state(current_setting('usoo.test_space')::uuid,0,'local:example.mp4',0,false);
insert into watchlists(workspace_id,title,media) values (current_setting('usoo.test_space')::uuid,'Movie','https://example.test/movie.mp4');
do $$ begin
 begin
  perform send_core_message(current_setting('usoo.test_space')::uuid,'nudge','Again');
  raise exception 'Rate limit missing';
 exception when raise_exception then if sqlerrm<>'Please wait before sending another message' then raise; end if; end;
 begin
  perform set_watch_state(current_setting('usoo.test_space')::uuid,0,'local:example.mp4',10,true);
  raise exception 'Stale state accepted';
 exception when raise_exception then if sqlerrm<>'Playback changed on the other device. Try again.' then raise; end if; end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
do $$ begin
 if (select count(*) from messages)<>2 or (select count(*) from watch_rooms)<>1 then raise exception 'Partner visibility failed'; end if;
 delete from messages where kind='chat';
 if not found and (select count(*) from messages)=2 then return; end if;
 raise exception 'Partner could delete another user message';
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select from messages) or exists(select from watch_rooms) or exists(select from watchlists) then raise exception 'Outsider visibility failed'; end if;
 begin
  perform send_core_message(current_setting('usoo.test_space')::uuid,'chat','Unavailable');
  raise exception 'Outsider write accepted';
 exception when raise_exception then if sqlerrm<>'Workspace unavailable' then raise; end if; end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
delete from messages where kind='chat';
select leave_workspace(false);
reset role;
do $$ begin
 if exists(select from messages) or exists(select from watch_rooms) or exists(select from watchlists) then raise exception 'Core data remained after unpairing'; end if;
end $$;
