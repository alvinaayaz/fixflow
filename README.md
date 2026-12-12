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

- The proposed cloud model is opt-in investigation saving with Supabase Auth and private Postgres rows protected by owner-based Row Level Security (RLS).
- CSV parsing and analysis remain browser-local. Selecting a file does not upload it; existing IndexedDB investigations are not automatically migrated.
- Cloud persistence is standard provider-managed encryption, not end-to-end encryption. The hosting/database provider may technically access stored plaintext under privileged access.
- Supabase SSR email/password sign-up, sign-in, verification callback, verified-session route protection, and sign-out are implemented as an authentication foundation. They require project environment variables and a configured Supabase Auth redirect allowlist to run.
- The active investigation now offers an explicit **Save separate cloud copy** action (3 MiB maximum); the account page lists and removes cloud copies. Local copies are never replaced or deleted by cloud actions. Cloud retrieval/update, live two-account verification, and automatic sync remain future gates.
- See [cloud architecture and privacy boundary](docs/cloud-architecture.md).

## Important limitations

- CSV upload is supported; XLS/XLSX upload is not implemented. Excel workbook export is supported.
- Investigations are stored only in this browser. Accounts are an authentication foundation only; there is no cloud persistence, cross-device access, or server backup.
- Source export serializes parsed CSV values; it is not a byte-for-byte copy of the uploaded file.
- Outlier detection is a heuristic and must not be treated as proof of an incorrect value.
- Cloud investigation storage, automatic sync, integrations, and AI providers are not enabled.

## Privacy

CSV parsing and analysis run in the user's browser. Saved investigations are stored in that browser's IndexedDB and are not sent to a server. Delete investigations from the library on shared devices. Do not add secrets to the repository or upload customer data to public issue reports.
