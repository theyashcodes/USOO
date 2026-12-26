begin;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 display_name text not null check(length(trim(display_name)) between 1 and 50),
 birthday date, avatar text check(avatar is null or (length(avatar)<=40000 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')), terms_version text not null check(terms_version='foundation-1'),
 consent_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table public.workspaces (
 id uuid primary key default gen_random_uuid(), nickname text check(length(nickname)<=60), start_date date, created_at timestamptz not null default now()
);
create table public.workspace_members (
 user_id uuid primary key references public.profiles on delete cascade, workspace_id uuid not null references public.workspaces on delete cascade
);
create index members_space on public.workspace_members(workspace_id);
create table public.partner_invitations (
 token uuid primary key default gen_random_uuid(), sender uuid unique not null references public.profiles on delete cascade, expires_at timestamptz not null default now()+interval '1 day'
);
create table public.blocks (owner uuid references public.profiles on delete cascade, blocked uuid references public.profiles on delete cascade, primary key(owner,blocked), check(owner<>blocked));
create table public.reports(id uuid primary key default gen_random_uuid(), owner uuid references public.profiles on delete set null, subject uuid references public.profiles on delete set null, reason text not null check(length(trim(reason)) between 1 and 500),created_at timestamptz default now());
create table public.user_preferences(id uuid primary key references public.profiles on delete cascade, widgets text[] not null default array['question','garden','countdown','memories']);
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.partner_invitations enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.user_preferences enable row level security;
revoke all on public.profiles,public.workspaces,public.workspace_members,public.partner_invitations,public.blocks,public.reports,public.user_preferences from public, anon, authenticated;
grant select,insert(id,display_name,birthday,avatar,terms_version),update(display_name,birthday,avatar) on public.profiles to authenticated;
grant select,insert,update on public.user_preferences to authenticated;
grant select on public.workspace_members,public.workspaces,public.partner_invitations to authenticated;
grant update(nickname,start_date) on public.workspaces to authenticated;
create policy own_profile on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy own_preferences on public.user_preferences for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy membership on public.workspace_members for select to authenticated using(user_id=auth.uid());
create policy shared_space on public.workspaces for all to authenticated using(id in(select workspace_id from public.workspace_members where user_id=auth.uid())) with check(id in(select workspace_id from public.workspace_members where user_id=auth.uid()));
create policy own_invite on public.partner_invitations for select to authenticated using(sender=auth.uid());
-- Blocks and reports are accessible only through narrowly scoped routines.
create function public.new_invite() returns uuid language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
 lock table public.workspace_members in share row exclusive mode;
 if exists(select from public.workspace_members where user_id=auth.uid()) then raise exception 'Already paired'; end if;
 if exists(select from public.partner_invitations where sender=auth.uid() and expires_at>now()+interval '23 hours 59 minutes 50 seconds') then raise exception 'Please wait ten seconds before replacing your invitation'; end if;
 insert into public.partner_invitations(sender) values(auth.uid()) on conflict(sender) do update set token=gen_random_uuid(),expires_at=now()+interval '1 day' returning token into t;
 return t;
end $$;
create function public.accept_invite(code uuid) returns void language plpgsql security definer set search_path='' as $$
declare partner uuid; space uuid;
begin
 lock table public.workspace_members in share row exclusive mode;
 select sender into partner from public.partner_invitations where token=code and expires_at>clock_timestamp() for update;
 if partner is null or partner=auth.uid() or exists(select from public.workspace_members where user_id in(partner,auth.uid())) or exists(select from public.blocks where (owner=partner and blocked=auth.uid()) or (owner=auth.uid() and blocked=partner)) then raise exception 'Invitation unavailable'; end if;
 insert into public.workspaces default values returning id into space;
 insert into public.workspace_members values(partner,space),(auth.uid(),space);
 delete from public.partner_invitations where sender in(partner,auth.uid());
end $$;
create function public.partner_profile() returns table(id uuid, display_name text) language sql stable security definer set search_path='' as $$
 select p.id,p.display_name from public.workspace_members me join public.workspace_members other on other.workspace_id=me.workspace_id and other.user_id<>me.user_id join public.profiles p on p.id=other.user_id where me.user_id=auth.uid()
$$;
create function public.leave_workspace(block_partner boolean default false) returns void language plpgsql security definer set search_path='' as $$
declare space uuid;
begin
 lock table public.workspace_members in share row exclusive mode;
 select workspace_id into space from public.workspace_members where user_id=auth.uid();
 if block_partner then insert into public.blocks select auth.uid(),user_id from public.workspace_members where workspace_id=space and user_id<>auth.uid() on conflict do nothing; end if;
 delete from public.workspaces where id=space;
end $$;
create index reports_owner_time on public.reports(owner,created_at);
create function public.report_partner(detail text) returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.profiles where id=auth.uid() for update;
 if exists(select from public.reports where owner=auth.uid() and created_at>now()-interval '1 minute') then raise exception 'Please wait before sending another report'; end if;
 insert into public.reports(owner,subject,reason) select auth.uid(),id,detail from public.partner_profile();
end $$;
create function public.delete_my_account() returns void language plpgsql security definer set search_path='' as $$
begin perform public.leave_workspace(false); delete from auth.users where id=auth.uid(); end $$;
revoke all on function public.new_invite(),public.accept_invite(uuid),public.partner_profile(),public.leave_workspace(boolean),public.report_partner(text),public.delete_my_account() from public,anon;
grant execute on function public.new_invite(),public.accept_invite(uuid),public.partner_profile(),public.leave_workspace(boolean),public.report_partner(text),public.delete_my_account() to authenticated;
commit;
