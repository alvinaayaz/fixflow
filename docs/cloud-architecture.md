# FIXFLOW cloud architecture and privacy boundary

## Decision

Use Supabase Auth and Postgres for account identity and opt-in cloud-saved investigations. Keep CSV parsing and data-quality analysis in the browser. Hosting is a separate deployment decision; the proposed target is the existing Next.js app on Render.

This is standard provider-managed cloud security, **not end-to-end encryption**. FIXFLOW's hosting/database providers may technically access plaintext stored in the database under their privileged operational access. The product must not claim otherwise.

## Data-flow rules

1. Selecting or analyzing a CSV never sends its contents to a server.
2. Existing IndexedDB investigations remain local after accounts are introduced.
3. A user must explicitly choose a cloud-save action before an investigation is transmitted.
4. Cloud-saved investigation contents are stored in a private Postgres table, not a public bucket.
5. The browser uses only the Supabase publishable key and the signed-in user's session. A service-role/secret key must never be shipped to client code.
6. Database Row Level Security (RLS) is the authorization boundary. UI filtering is not a security control.
7. Account deletion cascades to that account's investigation records through the owner foreign key. The UI must explain this consequence before deletion.
8. Local and cloud copies are separate. Deleting one must not silently delete the other.

## Initial database model

Apply migrations in filename order:

- `202612120001_create_private_investigations.sql` creates `public.investigations` with an `owner_id` foreign key to `auth.users`, JSONB payload fields, timestamps, an owner/update index, and separate RLS policies for select/insert/update/delete.
- `202612120002_update_investigation_timestamp.sql` adds a trigger that refreshes `updated_at` whenever an investigation row is updated. It is separate so an environment that already applied the first migration can upgrade without recreating the table.
- `202612120003_add_investigation_revision.sql` adds a server-controlled monotonic `version`. Every update increments it, even if a client submits a forged version value. Future cloud-save updates must match both the investigation ID and the version last read; a zero-row update is a conflict and must be reloaded rather than blindly retried.

The migrations intentionally create no Storage bucket and no public read policy. The insert and update policies require the authenticated UID to match `owner_id`, preventing a client from assigning another user's ownership.

## Automated database checks

The CI `database-security` job applies all three migrations to an isolated PostgreSQL 16 service. A minimal `auth.users` table and `auth.uid()` function simulate the Supabase JWT subject claim so tests can exercise the actual PostgreSQL RLS policies. The tests cover:

- user A and user B isolation for select, insert, update, and delete;
- rejection of attempts to insert a row under another user's owner ID;
- authenticated access to each user's own row;
- denial of table access to the anon role;
- automatic `updated_at` refresh and monotonic revision increments on update;
- stale revision updates affect no rows, and client-supplied version values cannot override the server revision;
- database rejection of malformed JSON payload shapes and invalid investigation names.

This is a useful database regression test, not a full Supabase deployment test. It does not validate Supabase Auth, API gateway behavior, email flows, or project configuration. The dedicated non-production Supabase two-account verification below remains a release gate.

## Authentication foundation

The app now includes Supabase SSR email/password account creation and sign-in, an email verification callback, sign-out, and server-verified session protection for `/account`. The server client uses the request cookie store; middleware refreshes cookies and calls `auth.getUser()` rather than trusting an unverified session payload. The browser never receives a service-role key.

Required environment variables are documented in `.env.example`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the project's public anon/publishable key only)
- `NEXT_PUBLIC_SITE_URL` (used as a fallback verification origin)

Configure the Supabase Auth site URL and redirect allowlist to include the deployed origin and `/auth/callback`. The account routes cannot be verified against a real provider until a dedicated non-production Supabase project is authorized and configured. Email confirmation behavior depends on that project's Auth settings.

Signing in does not read or upload IndexedDB investigations. The active investigation now has an explicit **Save separate cloud copy** action. It validates the submitted shape, caps the serialized payload at 3 MiB, verifies the user with `auth.getUser()`, and inserts through the user-scoped Supabase session (no service-role key). The local IndexedDB copy is not changed. The account page lists up to 100 cloud copies and supports removing a cloud copy without deleting the local original. A user can explicitly import a cloud copy as a new local investigation; this does not modify or delete the cloud record. Server-side update support uses the last-read revision and rejects stale writes, but the account UI does not yet offer an edit-and-update workflow for an existing cloud record. Each active-workspace cloud save creates a new cloud record.

## Sync behavior — not enabled yet

The schema and explicit copy workflow are a foundation, not a finished synchronization implementation. Before enabling cloud save, implement and test:

- live-provider verification of the implemented server-side identity/session handling using the current Next.js Supabase SSR pattern;
- explicit per-investigation Save to cloud / Remove cloud copy actions;
- payload validation and a clear size limit;
- safe error handling that never falls back to an unauthenticated write;
- cross-account isolation tests for every CRUD operation;
- stale-write/conflict detection before any automatic background sync;
- export and deletion controls, including account deletion behavior;
- privacy copy that distinguishes local-only data from cloud-saved data.

Do not enable background autosync until conflict handling is implemented and tested.

## Required security verification

Use two distinct authenticated test users, A and B, in a dedicated non-production Supabase project:

- A inserts a row with A's UID; B cannot select it.
- B cannot update or delete A's row, including when B supplies A's UUID.
- B cannot insert a row with A's UID.
- A can read, update and delete A's row.
- unauthenticated/anon requests cannot read or write rows.
- changing the client-side owner ID never changes the authenticated identity used by RLS.

A passing build or simulated PostgreSQL CI test is not evidence that the live Supabase RLS configuration works.

## Deployment and secrets

- Use a dedicated FIXFLOW Supabase project; do not reuse unrelated project environments.
- Keep project URL and publishable key in the appropriate public environment variables.
- Keep secret/service-role credentials out of Git, browser bundles, logs and client-side code.
- Configure production auth redirect URLs and email delivery before launch.
- Deploy only after the RLS isolation checks and end-to-end account flows pass.
