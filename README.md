# FIXFLOW — Business Data Intelligence

FIXFLOW is a browser-based CSV investigation workspace. It identifies missing values, exact normalized duplicate rows, numeric outliers (IQR screening), and case/spacing variants. Findings include row/column context, evidence, and suggested next steps. Multiple investigations are saved independently in browser storage, including each one's findings and review status.

## Current MVP

- CSV upload with a 15 MB client-side size limit
- Browser-local parsing and analysis (files are not sent to a server)
- Sample dataset for an immediate walkthrough
- Missing-value, duplicate, outlier, and formatting checks
- Search, severity views, review marking, CSV exports, and a two-sheet Excel workbook export
- Excel export stores all cells as text to preserve leading zeros and keep formula-like values inert
- Formula-injection protection for findings exports
- Independent saved investigations in browser IndexedDB

## Run locally

```bash
npm ci
npm run dev
```

Open http://localhost:3000.

## Checks

```bash
npm run typecheck
npm run build
npm run test:analyzer
npm run test:xlsx
npm run test:e2e
```

## Hosted-product foundation (in progress)

- Supabase Auth provides email/password sign-up, sign-in, email verification callback, and sign-out. The protected account route verifies the user on the server.
- CSV parsing and analysis remain browser-local. Selecting a file or signing in does not upload it; existing IndexedDB investigations are not automatically migrated.
- The active investigation offers an explicit **Save separate cloud copy** action, capped at 3 MiB. The account page lists, imports, and removes cloud copies.
- Importing a cloud copy creates a new local investigation. Removing a cloud copy does not delete its local original. Each save creates a separate cloud record; automatic sync and in-place cloud editing are not enabled.
- Cloud rows use owner-based Postgres Row Level Security (RLS), with server-side revision checks for update conflicts.
- Cloud storage uses standard provider-managed encryption, not end-to-end encryption. The hosting/database provider may technically access stored plaintext under privileged access.
- These flows require a dedicated Supabase project, configured Auth email delivery/redirects, and live two-account verification. No live project or production deployment is included in this branch.
- See [cloud architecture and privacy boundary](docs/cloud-architecture.md).

## Important limitations

- CSV upload is supported; XLS/XLSX upload is not implemented. Excel workbook export is supported.
- Local investigations remain in this browser unless explicitly saved as cloud copies. There is no automatic sync or background backup.
- Source export serializes parsed CSV values; it is not a byte-for-byte copy of the uploaded file.
- Outlier detection is a heuristic and must not be treated as proof of an incorrect value.
- Live-provider account verification, production hosting, account deletion UX, and automatic synchronization remain release gates.

## Privacy

CSV parsing and analysis run in the user's browser. Browser-local investigations are stored in IndexedDB and are not sent to a server unless the user explicitly selects **Save separate cloud copy**. Cloud-saved records are stored in the configured Supabase project and are subject to its provider-managed security and access model. Do not add secrets to the repository or upload customer data to public issue reports.
