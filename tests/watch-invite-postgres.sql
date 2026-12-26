-- Run only in an empty disposable database.
\ir relationship-postgres.sql
\ir ../supabase/migrations/004_watch_invites.sql
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select new_invite() as code \gset
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select accept_invite(:'code');
select set_config('usoo.test_space',(select id::text from workspaces),false);
select set_watch_state(current_setting('usoo.test_space')::uuid,0,'local:movie.mp4',0,false);
do $$ begin
 begin
   perform set_watch_state(current_setting('usoo.test_space')::uuid,1,'local:movie.mp4',0,true);
   raise exception 'Playback started before consent';
 exception when raise_exception then
   if sqlerrm<>'Your partner needs to accept the watch invite first' then raise; end if;
 end;
end $$;
select watch_invite(current_setting('usoo.test_space')::uuid,1,'request',23);
do $$ begin
 begin
   perform watch_invite(current_setting('usoo.test_space')::uuid,2,'accept');
   raise exception 'Requester accepted own invite';
 exception when raise_exception then
   if sqlerrm<>'This watch invite is unavailable' then raise; end if;
 end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select watch_invite(current_setting('usoo.test_space')::uuid,2,'decline');
do $$ begin
 if exists(select from watch_rooms where playing or invite_status<>'declined') then raise exception 'Decline failed'; end if;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select watch_invite(current_setting('usoo.test_space')::uuid,3,'request',34);
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select watch_invite(current_setting('usoo.test_space')::uuid,4,'accept');
do $$ begin
 if not exists(select from watch_rooms where playing and position=34 and invite_status='accepted') then raise exception 'Accept failed'; end if;
end $$;
select set_watch_state(current_setting('usoo.test_space')::uuid,5,'local:movie.mp4',72,true);
select set_watch_state(current_setting('usoo.test_space')::uuid,6,'local:other.mp4',0,false);
do $$ begin
 if exists(select from watch_rooms where invite_status is not null or invited_by is not null) then raise exception 'New source retained previous consent'; end if;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000002';
do $$ begin
 begin
   perform watch_invite(current_setting('usoo.test_space')::uuid,7,'request',12);
   raise exception 'Outsider could invite';
 exception when raise_exception then
   if sqlerrm<>'Workspace unavailable' then raise; end if;
 end;
end $$;
reset role;
