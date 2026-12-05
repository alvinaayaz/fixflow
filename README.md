# FIXFLOW — Business Data Intelligence

FIXFLOW is a browser-based CSV investigation workspace. It identifies missing values, exact normalized duplicate rows, numeric outliers (IQR screening), and case/spacing variants. Findings include row/column context, evidence, and suggested next steps. Review status is tracked in the current browser session.

## Current MVP

- CSV upload with a 15 MB client-side size limit
- Browser-local parsing and analysis (files are not sent to a server)
- Sample dataset for an immediate walkthrough
- Missing-value, duplicate, outlier, and formatting checks
- Search, severity views, review marking, and CSV exports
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
```

## Important limitations

- CSV only; XLS/XLSX is not implemented.
- Investigations and review state are not persisted across reloads.
- Source export serializes parsed CSV values; it is not a byte-for-byte copy of the uploaded file.
- Finding row numbers refer to logical CSV records (header is record 1), not physical text-file lines; quoted cells may span multiple physical lines.
- Blank-only records are skipped during import. Malformed or inconsistent-width records are rejected rather than partially imported.
- `package-lock.json` is committed; use `npm ci` for reproducible dependency installation.
- Outlier detection is a heuristic and must not be treated as proof of an incorrect value.
- No accounts, server-side storage, integrations, or AI provider are included in this MVP.

## Privacy

CSV parsing and analysis run in the user's browser. Do not add secrets to the repository. Never upload customer data to public issue reports.
