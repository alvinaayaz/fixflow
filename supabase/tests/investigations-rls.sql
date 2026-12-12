-- Exercise owner isolation and timestamp maintenance using JWT subject claims.
-- Run after bootstrap.sql and all migrations, as the postgres superuser.

-- User A creates a record. Backdate updated_at to make the trigger assertion deterministic.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);

insert into public.investigations (
  id, owner_id, name, source_filename, columns, rows, findings, reviewed, created_at, updated_at
) values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  'A private investigation',
  'a.csv',
  '["customer"]'::jsonb,
  '[{"customer":"A"}]'::jsonb,
  '[]'::jsonb,
  '[]'::jsonb,
  '2020-01-01T00:00:00Z',
  '2020-01-01T00:00:00Z'
);

reset role;

-- User B cannot read, update, or delete A's record and cannot spoof A as owner.
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);

do $$
begin
  if exists (select 1 from public.investigations where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'RLS failure: user B can read user A row';
  end if;

  update public.investigations
    set name = 'B changed A row'
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if found then
    raise exception 'RLS failure: user B updated user A row';
  end if;

  delete from public.investigations
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if found then
    raise exception 'RLS failure: user B deleted user A row';
  end if;

  begin
    insert into public.investigations (owner_id, name, source_filename, columns, rows)
    values (
      '11111111-1111-4111-8111-111111111111',
      'Spoofed owner',
      'spoof.csv',
      '[]'::jsonb,
      '[]'::jsonb
    );
    raise exception 'RLS failure: user B inserted a row for user A';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$$;

-- User B can create and read their own row.
insert into public.investigations (
  id, owner_id, name, source_filename, columns, rows
) values (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  '22222222-2222-4222-8222-222222222222',
  'B private investigation',
  'b.csv',
  '[]'::jsonb,
  '[]'::jsonb
);

-- Database constraints reject malformed JSON shapes and invalid metadata.
do $payload_constraints_check$
begin
  begin
    insert into public.investigations (owner_id, name, source_filename, columns, rows)
    values (
      '22222222-2222-4222-8222-222222222222',
      'Invalid columns shape',
      'invalid.csv',
      '{}'::jsonb,
      '[]'::jsonb
    );
    raise exception 'Constraint failure: object-shaped columns were accepted';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.investigations (owner_id, name, source_filename, columns, rows)
    values (
      '22222222-2222-4222-8222-222222222222',
      '',
      'invalid.csv',
      '[]'::jsonb,
      '[]'::jsonb
    );
    raise exception 'Constraint failure: empty investigation name was accepted';
  exception
    when check_violation then null;
  end;

  begin
    insert into public.investigations (owner_id, name, source_filename, columns, rows)
    values (
      '22222222-2222-4222-8222-222222222222',
      'Invalid rows shape',
      'invalid.csv',
      '[]'::jsonb,
      'null'::jsonb
    );
    raise exception 'Constraint failure: non-array rows payload was accepted';
  exception
    when check_violation then null;
  end;
end;
$payload_constraints_check$;

do $owner_transfer_check$
begin
  if not exists (select 1 from public.investigations where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then
    raise exception 'RLS failure: user B cannot read their own row';
  end if;

  -- A user must not be able to transfer ownership of their own row.
  begin
    update public.investigations
      set owner_id = '11111111-1111-4111-8111-111111111111'
      where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    raise exception 'RLS failure: user B reassigned their row to user A';
  exception
    when insufficient_privilege then
      null;
  end;

  -- Authenticated requests without a subject claim must not see another user's data.
  perform set_config('request.jwt.claim.sub', '', false);
  if exists (select 1 from public.investigations) then
    raise exception 'RLS failure: authenticated request without a subject can read rows';
  end if;
end;
$owner_transfer_check$;

reset role;

-- User A can read, update, and delete their own row. The trigger refreshes updated_at.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);

do $$
begin
  if not exists (select 1 from public.investigations where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'RLS failure: user A cannot read their own row';
  end if;
end;
$$;

update public.investigations
  set name = 'A updated investigation'
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

do $timestamp_check$
begin
  if not exists (
    select 1 from public.investigations
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and updated_at > '2020-01-01T00:00:00Z'::timestamptz
      and version = 2
  ) then
    raise exception 'Timestamp/revision trigger failure: updated_at or version was not refreshed';
  end if;
end;
$timestamp_check$;

-- A stale client revision must not overwrite a newer version.
do $stale_check$
declare
  affected_rows integer;
begin
  update public.investigations
    set name = 'Stale client overwrite'
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and version = 1;
  get diagnostics affected_rows = row_count;
  if affected_rows <> 0 then
    raise exception 'Concurrency failure: stale version 1 update unexpectedly matched';
  end if;
end;
$stale_check$;

-- Client-supplied revisions cannot move the server revision backwards or forwards.
update public.investigations
  set version = 999
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    and version = 2;

do $revision_check$
begin
  if not exists (
    select 1 from public.investigations
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and version = 3
  ) then
    raise exception 'Concurrency failure: server did not enforce monotonic revision';
  end if;
end;
$revision_check$;

delete from public.investigations
  where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

reset role;

-- Anonymous users have no table privileges.
set role anon;
do $$
begin
  begin
    execute 'select 1 from public.investigations';
    raise exception 'Privilege failure: anon can select investigations';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$$;
reset role;

-- Superuser-level final assertions ensure A's row was deleted and B's row remains.
do $$
begin
  if exists (select 1 from public.investigations where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'RLS failure: user A delete did not persist';
  end if;
  if not exists (select 1 from public.investigations where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then
    raise exception 'RLS failure: user B row was unexpectedly removed';
  end if;
end;
$$;

select 'RLS and updated_at integration checks passed' as result;
