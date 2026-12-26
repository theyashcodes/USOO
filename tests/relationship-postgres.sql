-- Run only in an empty disposable database.
\ir core-postgres.sql
\ir ../supabase/migrations/003_relationship.sql
set role authenticated;
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
select public.new_invite() as code \gset
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
select public.accept_invite(:'code');
select set_config('usoo.test_space',(select id::text from workspaces),false);
insert into relationship_entries(kind,title,day,end_day) values ('cycle','Period',current_date-2,current_date);
insert into relationship_entries(kind,title,workspace_id) values ('mood','Calm',current_setting('usoo.test_space')::uuid);
insert into relationship_entries(kind,title,body,workspace_id,unlock_at) values
 ('letter','Locked','Future message',current_setting('usoo.test_space')::uuid,now()+interval '1 day'),
 ('letter','Unlocked','Open now',current_setting('usoo.test_space')::uuid,now()-interval '1 day');
insert into question_answers(workspace_id,body) values(current_setting('usoo.test_space')::uuid,'First answer');
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
do $$ begin
 if (select count(*) from relationship_entries)<>2 or exists(select from relationship_entries where title in ('Period','Locked')) then raise exception 'Private or scheduled entry exposed'; end if;
 if exists(select from revealed_answers(current_setting('usoo.test_space')::uuid)) then raise exception 'Early answer exposure'; end if;
end $$;
insert into question_answers(workspace_id,body) values(current_setting('usoo.test_space')::uuid,'Second answer');
do $$ begin
 if (select count(*) from revealed_answers(current_setting('usoo.test_space')::uuid))<>2 then raise exception 'Mutual reveal failed'; end if;
end $$;
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
update relationship_entries set workspace_id=null where kind='mood';
set usoo.test_uid='00000000-0000-4000-8000-000000000003';
do $$ begin if exists(select from relationship_entries where kind='mood') then raise exception 'Revocation failed'; end if; end $$;
select leave_workspace(false);
set usoo.test_uid='00000000-0000-4000-8000-000000000004';
do $$ begin
 if (select count(*) from relationship_entries)<>2 or exists(select from question_answers) then raise exception 'Unpair retention failed'; end if;
end $$;
delete from relationship_entries where kind='cycle';
reset role;
do $$ begin if exists(select from relationship_entries where kind='cycle') then raise exception 'Cycle deletion failed'; end if; end $$;
