begin;

alter table public.relationship_entries
  add column if not exists photos text[] not null default '{}',
  add column if not exists mood text,
  add column if not exists category text;

alter table public.relationship_entries
  drop constraint if exists relationship_entries_mood_check,
  add constraint relationship_entries_mood_check
    check (mood is null or length(trim(mood)) between 1 and 40);

alter table public.relationship_entries
  drop constraint if exists relationship_entries_category_check,
  add constraint relationship_entries_category_check
    check (category is null or category in ('Adventures', 'Celebrations', 'Little Things', 'Special Days'));

alter table public.relationship_entries
  drop constraint if exists relationship_entries_photos_check,
  add constraint relationship_entries_photos_check
    check (cardinality(photos) <= 6 and (kind = 'memory' or cardinality(photos) = 0));

create or replace function public.validate_memory_photos() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item text;
begin
  if new.photos is not null then
    foreach item in array new.photos loop
      if item is null or length(item) > 40000 or item !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' then
        raise exception 'Each memory photo must be a compressed JPEG under 40 KB';
      end if;
    end loop;
  end if;
  return new;
end $$;

revoke all on function public.validate_memory_photos() from public, anon, authenticated;

drop trigger if exists check_memory_photos on public.relationship_entries;
create trigger check_memory_photos
  before insert or update on public.relationship_entries
  for each row execute function public.validate_memory_photos();

grant insert (photos, mood, category) on public.relationship_entries to authenticated;
grant update (title, body, day, photo, photos, color, mood, category) on public.relationship_entries to authenticated;

commit;
