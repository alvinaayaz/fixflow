-- Add a monotonic revision for optimistic concurrency control.
-- Clients must update with both id and the version they last read. A zero-row
-- update means the record changed elsewhere and must be reloaded before retrying.

alter table public.investigations
  add column if not exists version bigint not null default 1
  check (version > 0);

create or replace function public.set_investigation_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  new.version := old.version + 1;
  return new;
end;
$$;

revoke all on function public.set_investigation_updated_at() from public, anon, authenticated;
