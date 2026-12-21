begin;

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  nim text not null default '',
  program_studi text not null default '',
  company_name text not null default '',
  field_supervisor text not null default '',
  academic_supervisor text not null default '',
  start_date date,
  end_date date,
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists full_name text not null default '',
  add column if not exists nim text not null default '',
  add column if not exists program_studi text not null default '',
  add column if not exists company_name text not null default '',
  add column if not exists field_supervisor text not null default '',
  add column if not exists academic_supervisor text not null default '',
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists updated_at timestamptz not null default now();

do $migration$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'name'
  ) then
    execute $sql$update public.profiles set full_name = name where full_name = '' and name <> ''$sql$;
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'program'
  ) then
    execute $sql$update public.profiles set program_studi = program where program_studi = '' and program <> ''$sql$;
  end if;
end;
$migration$;

create table if not exists public.logbook_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  week_number integer not null default 1 check (week_number > 0),
  activity text not null,
  output text not null default '',
  obstacles text not null default '',
  category text not null default 'Coding',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.logbook_entries
  add column if not exists week_number integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists logbook_entries_user_date_idx
  on public.logbook_entries (user_id, entry_date desc);

create table if not exists public.logbook_entry_revisions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.logbook_entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  changed_fields text[] not null,
  changes jsonb not null,
  changed_at timestamptz not null default now(),
  constraint logbook_entry_revisions_fields_not_empty check (cardinality(changed_fields) > 0),
  constraint logbook_entry_revisions_changes_object check (jsonb_typeof(changes) = 'object')
);

create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Pengaturan kolom LogKP',
  columns_config jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.templates
  add column if not exists columns_config jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

do $migration$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'templates' and column_name = 'config'
  ) then
    execute $sql$
      update public.templates
         set columns_config = case
           when jsonb_typeof(config->'columns') = 'array' then config->'columns'
           when jsonb_typeof(config) = 'array' then config
           else '[]'::jsonb
         end
       where columns_config = '[]'::jsonb
    $sql$;
  end if;
end;
$migration$;

create index if not exists logbook_entry_revisions_owner_entry_time_idx
  on public.logbook_entry_revisions (user_id, entry_id, changed_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists logbook_entries_set_updated_at on public.logbook_entries;
create trigger logbook_entries_set_updated_at
  before update on public.logbook_entries
  for each row execute function public.set_updated_at();

drop trigger if exists templates_set_updated_at on public.templates;
create trigger templates_set_updated_at
  before update on public.templates
  for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

drop trigger if exists on_auth_user_created_logkp on auth.users;
create trigger on_auth_user_created_logkp
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.logbook_entries enable row level security;
alter table public.logbook_entry_revisions enable row level security;
alter table public.templates enable row level security;

drop policy if exists "Users manage their own profile" on public.profiles;
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (auth.uid() = id);
create policy profiles_insert_own on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy profiles_update_own on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy profiles_delete_own on public.profiles for delete to authenticated using (auth.uid() = id);

drop policy if exists "Users manage their own logbook entries" on public.logbook_entries;
drop policy if exists logbook_entries_select_own on public.logbook_entries;
drop policy if exists logbook_entries_insert_own on public.logbook_entries;
drop policy if exists logbook_entries_update_own on public.logbook_entries;
drop policy if exists logbook_entries_delete_own on public.logbook_entries;
create policy logbook_entries_select_own on public.logbook_entries for select to authenticated using (auth.uid() = user_id);
create policy logbook_entries_insert_own on public.logbook_entries for insert to authenticated with check (auth.uid() = user_id);
create policy logbook_entries_update_own on public.logbook_entries for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy logbook_entries_delete_own on public.logbook_entries for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Users manage their own logbook entry revisions" on public.logbook_entry_revisions;
drop policy if exists logbook_revisions_select_own on public.logbook_entry_revisions;
drop policy if exists logbook_revisions_insert_own on public.logbook_entry_revisions;
drop policy if exists logbook_revisions_update_own on public.logbook_entry_revisions;
drop policy if exists logbook_revisions_delete_own on public.logbook_entry_revisions;
create policy logbook_revisions_select_own
  on public.logbook_entry_revisions for select to authenticated
  using (auth.uid() = user_id and exists (
    select 1 from public.logbook_entries as entry
    where entry.id = entry_id and entry.user_id = auth.uid()
  ));
create policy logbook_revisions_insert_own
  on public.logbook_entry_revisions for insert to authenticated
  with check (auth.uid() = user_id and exists (
    select 1 from public.logbook_entries as entry
    where entry.id = entry_id and entry.user_id = auth.uid()
  ));
create policy logbook_revisions_update_own
  on public.logbook_entry_revisions for update to authenticated
  using (auth.uid() = user_id and exists (
    select 1 from public.logbook_entries as entry
    where entry.id = entry_id and entry.user_id = auth.uid()
  ))
  with check (auth.uid() = user_id and exists (
    select 1 from public.logbook_entries as entry
    where entry.id = entry_id and entry.user_id = auth.uid()
  ));
create policy logbook_revisions_delete_own
  on public.logbook_entry_revisions for delete to authenticated
  using (auth.uid() = user_id and exists (
    select 1 from public.logbook_entries as entry
    where entry.id = entry_id and entry.user_id = auth.uid()
  ));

drop policy if exists "Users manage their own templates" on public.templates;
drop policy if exists "Anyone can read shared templates" on public.templates;
drop policy if exists templates_select_own on public.templates;
drop policy if exists templates_insert_own on public.templates;
drop policy if exists templates_update_own on public.templates;
drop policy if exists templates_delete_own on public.templates;
create policy templates_select_own on public.templates for select to authenticated using (auth.uid() = user_id);
create policy templates_insert_own on public.templates for insert to authenticated with check (auth.uid() = user_id);
create policy templates_update_own on public.templates for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy templates_delete_own on public.templates for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.logbook_entries to authenticated;
grant select, insert, update, delete on public.logbook_entry_revisions to authenticated;
grant select, insert, update, delete on public.templates to authenticated;
revoke all on public.profiles, public.logbook_entries, public.logbook_entry_revisions, public.templates from public, anon;

create or replace function public.update_logbook_entry_with_revision(
  p_entry_id uuid,
  p_entry_date date,
  p_week_number integer,
  p_activity text,
  p_output text,
  p_obstacles text,
  p_category text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_entry public.logbook_entries%rowtype;
  v_activity text := pg_catalog.btrim(coalesce(p_activity, ''));
  v_output text := pg_catalog.btrim(coalesce(p_output, ''));
  v_obstacles text := pg_catalog.btrim(coalesce(p_obstacles, ''));
  v_category text := pg_catalog.btrim(coalesce(p_category, ''));
  v_changed_fields text[] := array[]::text[];
  v_changes jsonb := '{}'::jsonb;
  v_revision_id uuid;
  v_changed_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select entry.*
    into v_entry
    from public.logbook_entries as entry
   where entry.id = p_entry_id
     and entry.user_id = auth.uid()
   for update;

  if not found then
    raise exception 'Logbook entry not found' using errcode = 'P0002';
  end if;

  if v_entry.entry_date is distinct from p_entry_date then
    v_changed_fields := pg_catalog.array_append(v_changed_fields, 'date');
    v_changes := v_changes || pg_catalog.jsonb_build_object(
      'date', pg_catalog.jsonb_build_object('from', v_entry.entry_date::text, 'to', p_entry_date::text)
    );
  end if;
  if pg_catalog.btrim(v_entry.activity) is distinct from v_activity then
    v_changed_fields := pg_catalog.array_append(v_changed_fields, 'activity');
    v_changes := v_changes || pg_catalog.jsonb_build_object(
      'activity', pg_catalog.jsonb_build_object('from', pg_catalog.btrim(v_entry.activity), 'to', v_activity)
    );
  end if;
  if pg_catalog.btrim(v_entry.output) is distinct from v_output then
    v_changed_fields := pg_catalog.array_append(v_changed_fields, 'output');
    v_changes := v_changes || pg_catalog.jsonb_build_object(
      'output', pg_catalog.jsonb_build_object('from', pg_catalog.btrim(v_entry.output), 'to', v_output)
    );
  end if;
  if pg_catalog.btrim(v_entry.obstacles) is distinct from v_obstacles then
    v_changed_fields := pg_catalog.array_append(v_changed_fields, 'obstacles');
    v_changes := v_changes || pg_catalog.jsonb_build_object(
      'obstacles', pg_catalog.jsonb_build_object('from', pg_catalog.btrim(v_entry.obstacles), 'to', v_obstacles)
    );
  end if;
  if pg_catalog.btrim(v_entry.category) is distinct from v_category then
    v_changed_fields := pg_catalog.array_append(v_changed_fields, 'category');
    v_changes := v_changes || pg_catalog.jsonb_build_object(
      'category', pg_catalog.jsonb_build_object('from', pg_catalog.btrim(v_entry.category), 'to', v_category)
    );
  end if;

  if pg_catalog.cardinality(v_changed_fields) = 0 then
    return pg_catalog.jsonb_build_object('changed', false);
  end if;

  update public.logbook_entries
     set entry_date = p_entry_date,
         week_number = case when p_week_number > 0 then p_week_number else 1 end,
         activity = v_activity,
         output = v_output,
         obstacles = v_obstacles,
         category = v_category,
         updated_at = pg_catalog.now()
   where id = p_entry_id
     and user_id = auth.uid();

  insert into public.logbook_entry_revisions (
    entry_id, user_id, changed_fields, changes
  ) values (
    p_entry_id, auth.uid(), v_changed_fields, v_changes
  )
  returning id, changed_at into v_revision_id, v_changed_at;

  return pg_catalog.jsonb_build_object(
    'changed', true,
    'revision_id', v_revision_id,
    'changed_at', v_changed_at,
    'changed_fields', v_changed_fields,
    'changes', v_changes
  );
end;
$function$;

revoke all on function public.update_logbook_entry_with_revision(uuid, date, integer, text, text, text, text) from public;
grant execute on function public.update_logbook_entry_with_revision(uuid, date, integer, text, text, text, text) to authenticated;

commit;
