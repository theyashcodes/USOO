-- Run only in an empty disposable database.
\ir tab-pause-postgres.sql
\ir ../supabase/migrations/007_one_watch_player.sql
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select set_watch_state(current_setting('usoo.test_space')::uuid,7,'https://www.youtube.com/watch?v=AbCdEf12345',24,false);
select watch_invite(current_setting('usoo.test_space')::uuid,8,'request',24);
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select watch_invite(current_setting('usoo.test_space')::uuid,9,'accept');
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
\set share '00000000-0000-4000-8000-000000000345'
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','invite');
do $$ begin
 if not exists(select from watch_rooms where playing) then raise exception 'Pending share paused playback'; end if;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','accept');
do $$ begin
 if not exists(select from watch_rooms where not playing and position>=24 and revision=11) then
   raise exception 'Accepted share did not pause room';
 end if;
 begin
   perform set_watch_state(current_setting('usoo.test_space')::uuid,11,'https://www.youtube.com/watch?v=AbCdEf12345',24,true);
   raise exception 'Simultaneous playback allowed';
 exception when raise_exception then if sqlerrm<>'Stop tab sharing before starting room playback' then raise; end if; end;
end $$;
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','end');
do $$ begin
 if exists(select from watch_rooms where playing) then raise exception 'Room resumed automatically'; end if;
end $$;
select set_watch_state(current_setting('usoo.test_space')::uuid,11,'https://www.youtube.com/watch?v=AbCdEf12345',24,true);
reset role;
