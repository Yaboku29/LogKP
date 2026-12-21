create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  nim text not null default '',
  program text not null default '',
  company text not null default '',
  field_supervisor text not null default '',
  academic_supervisor text not null default '',
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.logbook_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  activity text not null,
  output text not null default '',
  obstacles text not null default '',
  category text not null default 'Coding',
  created_at timestamptz not null default now()
);

create index if not exists logbook_entries_user_date_idx
  on public.logbook_entries (user_id, entry_date desc);

create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null default 'Template saya',
  config jsonb not null default '{}'::jsonb,
  share_code text unique,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  constraint templates_owner_or_public check (user_id is not null or is_public)
);

alter table public.profiles enable row level security;
alter table public.logbook_entries enable row level security;
alter table public.templates enable row level security;

create policy "Users manage their own profile"
  on public.profiles for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users manage their own logbook entries"
  on public.logbook_entries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own templates"
  on public.templates for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Anyone can read shared templates"
  on public.templates for select
  using (is_public = true);
