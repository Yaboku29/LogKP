alter table public.logbook_entries
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.logbook_entry_revisions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.logbook_entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  changed_fields text[] not null,
  changes jsonb not null,
  changed_at timestamptz not null default now(),
  constraint logbook_entry_revisions_fields_not_empty
    check (cardinality(changed_fields) > 0),
  constraint logbook_entry_revisions_changes_object
    check (jsonb_typeof(changes) = 'object')
);

create index if not exists logbook_entry_revisions_owner_entry_time_idx
  on public.logbook_entry_revisions (user_id, entry_id, changed_at desc);

alter table public.logbook_entry_revisions enable row level security;

create policy "Users manage their own logbook entry revisions"
  on public.logbook_entry_revisions for all
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.logbook_entries as entry
      where entry.id = entry_id and entry.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.logbook_entries as entry
      where entry.id = entry_id and entry.user_id = auth.uid()
    )
  );

create or replace function public.update_logbook_entry_with_revision(
  p_entry_id uuid,
  p_entry_date date,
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

  if cardinality(v_changed_fields) = 0 then
    return pg_catalog.jsonb_build_object('changed', false);
  end if;

  update public.logbook_entries
     set entry_date = p_entry_date,
         activity = v_activity,
         output = v_output,
         obstacles = v_obstacles,
         category = v_category,
         updated_at = now()
   where id = p_entry_id
     and user_id = auth.uid();

  insert into public.logbook_entry_revisions (
    entry_id, user_id, changed_fields, changes
  ) values (
    p_entry_id, auth.uid(), v_changed_fields, v_changes
  );

  return pg_catalog.jsonb_build_object(
    'changed', true,
    'changed_fields', v_changed_fields,
    'changes', v_changes
  );
end;
$function$;

revoke all on function public.update_logbook_entry_with_revision(uuid, date, text, text, text, text) from public;
grant execute on function public.update_logbook_entry_with_revision(uuid, date, text, text, text, text) to authenticated;
