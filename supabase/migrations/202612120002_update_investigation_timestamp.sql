-- Keep investigation ordering metadata accurate on every update.
-- This is separate from the initial table migration so already-applied schemas can upgrade safely.

create or replace function public.set_investigation_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.set_investigation_updated_at() from public, anon, authenticated;

drop trigger if exists investigations_set_updated_at on public.investigations;
create trigger investigations_set_updated_at
  before update on public.investigations
  for each row
  execute function public.set_investigation_updated_at();
