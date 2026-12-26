begin;

create table if not exists public.message_deletions (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  message_id uuid not null references public.messages on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);

create index if not exists message_deletions_user_space
  on public.message_deletions (user_id, workspace_id);

alter table public.message_deletions enable row level security;
revoke all on public.message_deletions from public, anon, authenticated;
grant select, insert, delete on public.message_deletions to authenticated;

create policy own_message_deletions on public.message_deletions
  for all to authenticated
  using (
    user_id = auth.uid()
    and workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid())
  );

commit;
