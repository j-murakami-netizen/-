-- LTC Manager Supabase schema
-- Run this SQL in the Supabase SQL editor.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  facility_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  settings_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists public.monthly_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  target_month text not null,
  revenue numeric not null default 0,
  cost numeric not null default 0,
  profit numeric not null default 0,
  profit_margin numeric not null default 0,
  budget_achievement_rate numeric not null default 0,
  budget_shortfall numeric not null default 0,
  vacant_beds numeric not null default 0,
  required_additional_patients numeric not null default 0,
  active_patients numeric not null default 0,
  daily_revenue_per_patient numeric not null default 0,
  required_staff_count numeric not null default 0,
  labor_cost_ratio numeric not null default 0,
  break_even_occupancy_rate numeric not null default 0,
  patient_mix_json jsonb not null default '[]'::jsonb,
  staffing_json jsonb not null default '[]'::jsonb,
  cost_detail_json jsonb not null default '{}'::jsonb,
  addon_json jsonb not null default '[]'::jsonb,
  memo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, target_month)
);

create index if not exists monthly_results_user_month_idx
  on public.monthly_results (user_id, target_month desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
before update on public.user_settings
for each row execute function public.set_updated_at();

drop trigger if exists monthly_results_set_updated_at on public.monthly_results;
create trigger monthly_results_set_updated_at
before update on public.monthly_results
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.monthly_results enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles for select
using (auth.uid() = user_id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles for insert
with check (auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
on public.user_settings for select
using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
on public.user_settings for insert
with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
on public.user_settings for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "monthly_results_select_own" on public.monthly_results;
create policy "monthly_results_select_own"
on public.monthly_results for select
using (auth.uid() = user_id);

drop policy if exists "monthly_results_insert_own" on public.monthly_results;
create policy "monthly_results_insert_own"
on public.monthly_results for insert
with check (auth.uid() = user_id);

drop policy if exists "monthly_results_update_own" on public.monthly_results;
create policy "monthly_results_update_own"
on public.monthly_results for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "monthly_results_delete_own" on public.monthly_results;
create policy "monthly_results_delete_own"
on public.monthly_results for delete
using (auth.uid() = user_id);
