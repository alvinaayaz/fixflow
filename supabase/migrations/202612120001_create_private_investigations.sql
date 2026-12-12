-- FIXFLOW cloud persistence foundation.
-- This migration creates storage only. It does not upload or migrate browser-local data.
-- The application must use the authenticated user's session; never use a service-role key in a browser.

create table if not exists public.investigations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  source_filename text not null check (char_length(source_filename) between 1 and 255),
  columns jsonb not null check (jsonb_typeof(columns) = 'array'),
  rows jsonb not null check (jsonb_typeof(rows) = 'array'),
  findings jsonb not null default '[]'::jsonb check (jsonb_typeof(findings) = 'array'),
  reviewed jsonb not null default '[]'::jsonb check (jsonb_typeof(reviewed) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists investigations_owner_updated_idx
  on public.investigations (owner_id, updated_at desc);

alter table public.investigations enable row level security;

revoke all on table public.investigations from anon, authenticated;
grant select, insert, update, delete on table public.investigations to authenticated;

drop policy if exists "Users can read their own investigations" on public.investigations;
create policy "Users can read their own investigations"
  on public.investigations for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can create their own investigations" on public.investigations;
create policy "Users can create their own investigations"
  on public.investigations for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Users can update their own investigations" on public.investigations;
create policy "Users can update their own investigations"
  on public.investigations for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Users can delete their own investigations" on public.investigations;
create policy "Users can delete their own investigations"
  on public.investigations for delete
  to authenticated
  using ((select auth.uid()) = owner_id);
