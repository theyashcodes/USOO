begin;

alter table public.messages
  add column if not exists reply_to uuid references public.messages on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists disappear_seconds integer,
  add column if not exists read_at timestamptz,
  add column if not exists reactions jsonb not null default '{}'::jsonb,
  add column if not exists attachment jsonb,
  add column if not exists pinned boolean not null default false,
  add column if not exists encrypted boolean not null default false;

create index if not exists messages_expires_idx
  on public.messages (expires_at)
  where expires_at is not null;

create table if not exists public.chat_themes (
  id text primary key,
  name text not null,
  version integer not null default 1,
  tokens jsonb not null,
  seasonal_tag text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.chat_themes enable row level security;
revoke all on public.chat_themes from public, anon, authenticated;
grant select on public.chat_themes to authenticated;
create policy read_active_chat_themes on public.chat_themes
  for select to authenticated using (active = true);

create table if not exists public.conversation_settings (
  workspace_id uuid primary key references public.workspaces on delete cascade,
  shared_theme_id text not null default 'cotton-candy',
  shared_theme_version integer not null default 1,
  disappear_seconds integer,
  disappear_mode text not null default 'off'
    check (disappear_mode in ('off', 'on_leave', 'after_read')),
  updated_by uuid references public.profiles on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.conversation_settings enable row level security;
revoke all on public.conversation_settings from public, anon, authenticated;
grant select, insert, update on public.conversation_settings to authenticated;
create policy rw_conversation_settings on public.conversation_settings
  for all to authenticated
  using (workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid()))
  with check (workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid()));

create table if not exists public.user_chat_preferences (
  user_id uuid not null references public.profiles on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  personal_theme_id text,
  use_shared_theme boolean not null default true,
  read_receipts boolean not null default true,
  online_status boolean not null default true,
  nudge_enabled boolean not null default true,
  notification_preview boolean not null default true,
  privacy_blur boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, workspace_id)
);

alter table public.user_chat_preferences enable row level security;
revoke all on public.user_chat_preferences from public, anon, authenticated;
grant select, insert, update on public.user_chat_preferences to authenticated;
create policy rw_own_chat_prefs on public.user_chat_preferences
  for all to authenticated
  using (
    user_id = auth.uid()
    and workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid())
  );

create table if not exists public.conversation_keys (
  user_id uuid not null references public.profiles on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  public_key_jwk jsonb not null,
  fingerprint text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, workspace_id)
);

alter table public.conversation_keys enable row level security;
revoke all on public.conversation_keys from public, anon, authenticated;
grant select, insert, update on public.conversation_keys to authenticated;
create policy read_workspace_keys on public.conversation_keys
  for select to authenticated
  using (workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid()));
create policy write_own_key on public.conversation_keys
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid())
  );
create policy update_own_key on public.conversation_keys
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and workspace_id in (select workspace_id from public.workspace_members where user_id = auth.uid())
  );

create or replace function public.send_rich_message(
  space uuid,
  category text,
  content text,
  reply_id uuid default null,
  attachment_data jsonb default null,
  is_encrypted boolean default false,
  ttl_seconds integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  since timestamptz;
  new_id uuid;
begin
  if category not in ('chat', 'room', 'nudge') or category is null then
    raise exception 'Unknown message category';
  end if;
  perform 1 from public.workspace_members where user_id = auth.uid() and workspace_id = space for update;
  if not found then
    raise exception 'Workspace unavailable';
  end if;
  since := clock_timestamp() - case when category = 'nudge' then interval '1 minute' else interval '10 seconds' end;
  if (select count(*) from public.messages where sender = auth.uid() and kind = category and created_at > since)
     >= (case when category = 'nudge' then 1 else 15 end) then
    raise exception 'Please wait before sending another message';
  end if;
  insert into public.messages(
    workspace_id, sender, kind, body, reply_to, attachment, encrypted, disappear_seconds
  )
  values (
    space, auth.uid(), category, trim(content), reply_id, attachment_data, is_encrypted, ttl_seconds
  )
  returning id into new_id;
  return new_id;
end $$;

create or replace function public.edit_core_message(space uuid, message_id uuid, content text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.messages
  set body = trim(content), edited_at = clock_timestamp()
  where id = message_id
    and workspace_id = space
    and sender = auth.uid()
    and kind in ('chat', 'room');
  if not found then raise exception 'Message unavailable'; end if;
end $$;

create or replace function public.toggle_message_reaction(space uuid, message_id uuid, emoji text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_reactions jsonb;
  users jsonb;
  uid text := auth.uid()::text;
begin
  perform 1 from public.workspace_members where user_id = auth.uid() and workspace_id = space;
  if not found then raise exception 'Workspace unavailable'; end if;
  select reactions into current_reactions from public.messages
  where id = message_id and workspace_id = space for update;
  if not found then raise exception 'Message unavailable'; end if;
  users := coalesce(current_reactions -> emoji, '[]'::jsonb);
  if users ? uid then
    users := (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements_text(users) x where x <> uid);
  else
    users := users || jsonb_build_array(uid);
  end if;
  update public.messages
  set reactions = jsonb_set(coalesce(reactions, '{}'::jsonb), array[emoji], users)
  where id = message_id and workspace_id = space;
end $$;

create or replace function public.pin_core_message(space uuid, message_id uuid, state boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.workspace_members where user_id = auth.uid() and workspace_id = space;
  if not found then raise exception 'Workspace unavailable'; end if;
  update public.messages set pinned = state where id = message_id and workspace_id = space;
end $$;

create or replace function public.mark_messages_read(space uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.workspace_members where user_id = auth.uid() and workspace_id = space;
  if not found then raise exception 'Workspace unavailable'; end if;
  update public.messages
  set read_at = coalesce(read_at, clock_timestamp()),
      expires_at = case
        when disappear_seconds is not null and disappear_seconds > 0 and expires_at is null
          then clock_timestamp() + make_interval(secs => disappear_seconds)
        else expires_at
      end
  where workspace_id = space
    and sender <> auth.uid()
    and kind = 'chat'
    and read_at is null;
end $$;

create or replace function public.purge_expired_messages(space uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.workspace_members where user_id = auth.uid() and workspace_id = space;
  if not found then return; end if;
  delete from public.messages
  where workspace_id = space
    and expires_at is not null
    and expires_at <= clock_timestamp();
end $$;

revoke all on function
  public.send_rich_message(uuid, text, text, uuid, jsonb, boolean, integer),
  public.edit_core_message(uuid, uuid, text),
  public.toggle_message_reaction(uuid, uuid, text),
  public.pin_core_message(uuid, uuid, boolean),
  public.mark_messages_read(uuid),
  public.purge_expired_messages(uuid)
from public, anon;

grant execute on function
  public.send_rich_message(uuid, text, text, uuid, jsonb, boolean, integer),
  public.edit_core_message(uuid, uuid, text),
  public.toggle_message_reaction(uuid, uuid, text),
  public.pin_core_message(uuid, uuid, boolean),
  public.mark_messages_read(uuid),
  public.purge_expired_messages(uuid)
to authenticated;

drop trigger if exists message_changed on public.messages;
create trigger message_changed
  after insert or update or delete on public.messages
  for each row execute function public.notify_core_change();

commit;
