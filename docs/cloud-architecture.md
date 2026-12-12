# FIXFLOW cloud architecture and privacy boundary

## Decision

Use Supabase Auth and Postgres for account identity and opt-in cloud-saved investigations. Keep CSV parsing and data-quality analysis in the browser. The current non-production staging build is hosted on Vercel; this is not a public commercial production release.

This is standard provider-managed cloud security, **not end-to-end encryption**. FIXFLOW's hosting/database providers may technically access plaintext stored in the database under their privileged operational access.

## Data-flow rules

1. Selecting or analyzing a CSV never sends its contents to a server.
2. Existing IndexedDB investigations remain local after accounts are introduced.
3. A user must explicitly choose **Save separate cloud copy** before an investigation is transmitted.
4. Cloud-saved investigation contents are stored in a private Postgres table, not a public bucket.
5. The browser uses only the Supabase publishable key and the signed-in user's session. A service-role/secret key must never be shipped to client code.
6. Database Row Level Security (RLS) is the authorization boundary. UI filtering is not a security control.
7. Account deletion cascades to that account's investigation records through the owner foreign key. Account deletion is not currently exposed in the UI.
8. Local and cloud copies are separate. Deleting one must not silently delete the other.

## Initial database model

Apply migrations in filename order:

- `202612120001_create_private_investigations.sql` creates `public.investigations` with an `owner_id` foreign key to `auth.users`, JSONB payload fields, timestamps, an owner/update index, and separate RLS policies for select/insert/update/delete.
- `202612120002_update_investigation_timestamp.sql` adds a trigger that refreshes `updated_at` whenever an investigation row is updated.
- `202612120003_add_investigation_revision.sql` adds a server-controlled monotonic `version`. Every update increments it, even if a client submits a forged version value. Updates must match both the investigation ID and the version last read; a zero-row update is a conflict and must be reloaded rather than blindly retried.

The migrations intentionally create no Storage bucket and no public read policy. The insert and update policies require the authenticated UID to match `owner_id`, preventing a client from assigning another user's ownership.

## Automated database checks

The CI `database-security` job applies all three migrations to an isolated PostgreSQL 16 service. A minimal `auth.users` table and `auth.uid()` function simulate the Supabase JWT subject claim so tests can exercise the actual PostgreSQL RLS policies. Tests cover:

- user A and user B isolation for select, insert, update, and delete;
- rejection of attempts to insert a row under another user's owner ID;
- authenticated access to each user's own row;
- denial of table access to the anon role;
- automatic `updated_at` refresh and monotonic revision increments on update;
- stale revision updates affect no rows, and client-supplied version values cannot override the server revision;
- database rejection of malformed JSON payload shapes and invalid investigation names.

This is a useful database regression test, not a full Supabase deployment test. It does not validate Supabase Auth, API gateway behavior, email flows, or project configuration. Live two-account verification remains a release gate.

## Authentication and cloud-copy behavior

The app includes Supabase SSR email/password account creation and sign-in, an email verification callback, sign-out, and server-verified session protection for `/account`. The server client uses the request cookie store; middleware refreshes cookies and calls `auth.getUser()` rather than trusting an unverified session payload. The browser never receives a service-role key.

Required environment variables are documented in `.env.example`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the project's public anon/publishable key only)
- `NEXT_PUBLIC_SITE_URL` (used as the verification origin)

The dedicated non-production Supabase project has been created and the database migrations have been applied. Its Auth site URL and redirect allowlist still require final confirmation/configuration for the Vercel branch origin and `/auth/callback`. The login page and callback route render on the staging deployment, but real signup, email verification, sign-in, and authenticated cloud operations have not yet been verified against live Auth.

Signing in does not read or upload IndexedDB investigations. The active investigation has an explicit **Save separate cloud copy** action. It validates the submitted shape, caps the serialized payload at 3 MiB, verifies the user with `auth.getUser()`, and inserts through the user-scoped Supabase session (no service-role key). The local IndexedDB copy is not changed.

The account page lists up to 100 cloud copies and supports:
- importing a cloud copy as a **new** local investigation, without modifying or deleting the cloud record;
- removing a cloud copy without deleting the local original.

Each active-workspace cloud save creates a new cloud record. Server-side update support uses the last-read revision and rejects stale writes, but the UI does not yet offer an edit-and-update workflow for an existing cloud record. Automatic sync is not enabled.

## Remaining release gates

Before calling FIXFLOW a live hosted product:

- complete and verify Supabase Auth site URL, redirect allowlist, and email delivery settings;
- run live two-account isolation tests against the actual Supabase API for read, insert, update, and delete;
- verify save, list, import, and delete end-to-end with real authenticated sessions;
- add account deletion UX that explains cascading cloud-data deletion;
- decide on a hosting plan appropriate for the intended use; the current Vercel Hobby staging setup is not a verified commercial production arrangement;
- verify production environment variables, security headers, backups/retention, and operational monitoring;
- test realistic large CSVs in supported browsers and confirm responsive behavior.

Do not enable background autosync until conflict handling is implemented and tested. Do not promote to production until the live RLS isolation checks and account flows pass.

## Deployment and secrets

- Use the dedicated FIXFLOW Supabase project; do not reuse unrelated project environments.
- The current Vercel deployment is a protected staging build from `work/cloud-foundation`, not a production release.
- Keep project URL and publishable key in the appropriate public environment variables.
- Keep secret/service-role credentials out of Git, browser bundles, logs and client-side code.
- Configure production auth redirect URLs and email delivery before launch.
- A passing build or simulated PostgreSQL CI test is not evidence that live Supabase RLS configuration works.
