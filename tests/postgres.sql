-- Run only in an empty disposable PostgreSQL database.
\set ON_ERROR_STOP on
do $$ begin
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
 if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''usoo.test_uid'',true),'''')::uuid';
grant usage on schema auth to authenticated;
\ir ../supabase/migrations/001_foundation.sql
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into public.profiles(id,display_name,terms_version) select id,'Test','foundation-1' from auth.users;
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000001';
select public.new_invite() as expired \gset
reset role;
update partner_invitations set expires_at=now()-interval '1 day';
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000002';
select set_config('usoo.test_code',:'expired',false);
do $$ begin
 begin perform public.accept_invite(current_setting('usoo.test_code')::uuid); raise exception 'Expiry check failed';
 exception when raise_exception then if sqlerrm<>'Invitation unavailable' then raise; end if; end;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000001';
select public.new_invite() as code \gset
set usoo.test_uid='00000000-0000-4000-8000-000000000002';
select public.accept_invite(:'code');
do $$ begin
 if (select count(*) from public.profiles)<>1 or (select count(*) from public.partner_profile())<>1 or (select count(*) from public.workspaces)<>1 then raise exception 'Paired visibility failed'; end if;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
do $$ begin if exists(select from public.workspaces) or exists(select from public.partner_profile()) then raise exception 'Unpaired visibility failed'; end if; end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000002';
select public.report_partner('Test report');
select public.leave_workspace(true);
select public.new_invite() as blocked \gset
set usoo.test_uid='00000000-0000-4000-8000-000000000001';
select set_config('usoo.test_code',:'blocked',false);
do $$ begin
 begin perform public.accept_invite(current_setting('usoo.test_code')::uuid); raise exception 'Block failed';
 exception when raise_exception then if sqlerrm<>'Invitation unavailable' then raise; end if; end;
end $$;
select public.delete_my_account();
reset role;
do $$ begin if (select count(*) from auth.users)<>2 or exists(select from public.workspaces) or (select count(*) from reports)<>1 then raise exception 'Cleanup failed'; end if; end $$;
