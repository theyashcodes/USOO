-- Run only in an empty disposable database.
\ir watch-invite-postgres.sql
\ir ../supabase/migrations/005_tab_sharing.sql
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
\set share '00000000-0000-4000-8000-000000000123'
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','invite');
do $$ begin
 begin
   perform change_tab_share(current_setting('usoo.test_space')::uuid,'00000000-0000-4000-8000-000000000123','offer','fixture-offer');
   raise exception 'Offer stored before consent';
 exception when raise_exception then if sqlerrm<>'This tab sharing action is unavailable' then raise; end if; end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000002';
do $$ begin
 if exists(select from tab_shares) then raise exception 'Tab invitation exposed to outsider'; end if;
 begin
   perform change_tab_share(current_setting('usoo.test_space')::uuid,'00000000-0000-4000-8000-000000000123','accept');
   raise exception 'Outsider accepted';
 exception when raise_exception then if sqlerrm<>'Workspace unavailable' then raise; end if; end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','accept');
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','offer','fixture-offer');
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','answer','fixture-answer');
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','connected');
do $$ begin
 if not exists(select from tab_shares where connected and offer is null and answer is null) then raise exception 'Completed exchange retained signaling'; end if;
end $$;
select change_tab_share(current_setting('usoo.test_space')::uuid,:'share','end');
reset role;
do $$ begin if exists(select from tab_shares) then raise exception 'Ended tab share remained'; end if; end $$;
