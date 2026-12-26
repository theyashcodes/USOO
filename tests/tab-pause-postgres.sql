-- Run only in an empty disposable database.
\ir tab-share-postgres.sql
\ir ../supabase/migrations/006_tab_share_pause.sql
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
\set share '00000000-0000-4000-8000-000000000234'
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','invite');
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','accept');
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','offer','fixture-offer');
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','answer','fixture-answer');
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','connected');
do $$ begin
 begin
   perform tab_share_pause(current_setting('usoo.test_space')::uuid,'00000000-0000-4000-8000-000000000234');
   raise exception 'Host sent viewer-only action';
 exception when raise_exception then if sqlerrm<>'This pause request is unavailable' then raise; end if; end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select tab_share_pause(current_setting('usoo.test_space')::uuid,:'share');
select pause_requested_at as requested from tab_shares where id=:'share' \gset
do $$ begin
 begin
   perform tab_share_pause(current_setting('usoo.test_space')::uuid,'00000000-0000-4000-8000-000000000234');
   raise exception 'Pause cooldown missing';
 exception when raise_exception then if sqlerrm<>'Please wait before sending another pause request' then raise; end if; end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select tab_share_pause(current_setting('usoo.test_space')::uuid,:'share',:'requested');
do $$ begin
 if not exists(select from tab_shares where pause_acknowledged_at is not null) then raise exception 'Pause acknowledgement missing'; end if;
end $$;
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','end');
reset role;
