"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { ArrowDownToLine, Check, CircleHelp, FileDown, FileSpreadsheet, Search, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { analyzeRows, findingsToCsv, toCsv, type Finding, type RowData } from "@/lib/analyze";
import { clearWorkspace as clearStoredWorkspace, loadWorkspace, saveWorkspace } from "@/lib/workspace-storage";

type Tab = "All findings" | "High priority" | "Reviewed";
const demoRows: RowData[] = [
  { customer: "Acme Ltd", amount: "120", category: "Software", email: "sales@acme.example" },
  { customer: "Northstar Inc", amount: "95", category: "Hardware", email: "ops@northstar.example" },
  { customer: "", amount: "110", category: "Services", email: "team@field.example" },
  { customer: "Green Field Co", amount: "", category: "Services", email: "hello@greenfield.example" },
  { customer: "Acme Ltd", amount: "120", category: "Software", email: "sales@acme.example" },
  { customer: "ACME LTD", amount: "120", category: "Software", email: "SALES@ACME.EXAMPLE" },
];

function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob(["\uFEFF", content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Home() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<RowData[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [filename, setFilename] = useState("No file loaded");
  const [findings, setFindings] = useState<Finding[]>([]);
  const [reviewed, setReviewed] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>("All findings");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("Upload a CSV or explore the sample dataset to begin.");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [storageStatus, setStorageStatus] = useState("Checking browser storage…");

  useEffect(() => {
    let active = true;
    loadWorkspace()
      .then((saved) => {
        if (!active) return;
        if (saved) {
          setRows(saved.rows);
          setColumns(saved.columns);
          setFilename(saved.filename);
          setFindings(saved.findings);
          setReviewed(saved.reviewed);
          setNotice(`Restored ${saved.rows.length.toLocaleString()} records from this browser.`);
          setStorageStatus("Saved in this browser");
        } else {
          setStorageStatus("No saved investigation");
        }
      })
      .catch(() => {
        if (!active) return;
        setStorageStatus("Local saving unavailable");
        setNotice("Browser storage is unavailable. You can still analyze this file, but it may not be restored after closing the tab.");
      })
      .finally(() => {
        if (active) setRestoring(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (restoring) return;
    if (rows.length === 0) {
      clearStoredWorkspace()
        .then(() => setStorageStatus("No saved investigation"))
        .catch(() => setStorageStatus("Local saving unavailable"));
      return;
    }
    const savedAt = new Date().toISOString();
    setStorageStatus("Saving locally…");
    saveWorkspace({ rows, columns, filename, findings, reviewed, savedAt })
      .then(() => setStorageStatus("Saved in this browser"))
      .catch(() => {
        setStorageStatus("Could not save locally");
        setNotice("Your analysis is available in this tab, but the browser could not save it for the next visit. Check available browser storage.");
      });
  }, [restoring, rows, columns, filename, findings, reviewed]);

  const visible = useMemo(() => findings.filter((finding) => {
    const matchesTab = tab === "All findings" || (tab === "High priority" ? finding.severity === "high" : reviewed.includes(finding.id));
    const haystack = [finding.type, finding.column, finding.value, finding.explanation, String(finding.row)].join(" ").toLowerCase();
    return matchesTab && haystack.includes(query.toLowerCase());
  }), [findings, query, reviewed, tab]);

  const counts = useMemo(() => ({
    high: findings.filter((f) => f.severity === "high" && !reviewed.includes(f.id)).length,
    medium: findings.filter((f) => f.severity === "medium" && !reviewed.includes(f.id)).length,
    low: findings.filter((f) => f.severity === "low" && !reviewed.includes(f.id)).length,
  }), [findings, reviewed]);

  function loadData(data: RowData[], name: string) {
    const cols = Object.keys(data[0] ?? {});
    if (!cols.length || !data.length) {
      setNotice("This file has no usable rows or header columns.");
      return;
    }
    setRows(data);
    setColumns(cols);
    setFilename(name);
    setFindings(analyzeRows(data, cols));
    setReviewed([]);
    setTab("All findings");
    setNotice(`Loaded ${data.length.toLocaleString()} records. Review the findings below.`);
  }

  function handleFile(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setNotice("Please choose a CSV file. Excel workbook upload is not supported yet.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setNotice("This CSV exceeds the 15 MB browser-analysis limit.");
      return;
    }
    setBusy(true);
    Papa.parse<string[]>(file, {
      header: false,
      worker: true,
      skipEmptyLines: "greedy",
      dynamicTyping: false,
      complete: (result) => {
        const records = result.data;
        const headers = (records[0] ?? []).map((header) => header.trim());
        if (!headers.length || headers.some((header) => !header)) {
          setBusy(false);
          setNotice("Every CSV column must have a non-empty header. Fix the header row and upload the file again. Your existing analysis remains unchanged.");
          return;
        }
        if (new Set(headers).size !== headers.length) {
          setBusy(false);
          setNotice("The CSV contains duplicate column names (including names that differ only by surrounding spaces). Rename the repeated headers and upload it again. Your existing analysis remains unchanged.");
          return;
        }
        if (result.errors.length) {
          const firstError = result.errors[0];
          setBusy(false);
          setNotice(`CSV parsing stopped: ${firstError.code} — ${firstError.message}. No partial data was loaded; your existing analysis remains unchanged. Correct the file and try again.`);
          return;
        }
        const expectedFieldCount = headers.length;
        const inconsistentRecordIndex = records.findIndex(
          (record, index) => index > 0 && record.length !== expectedFieldCount,
        );
        if (inconsistentRecordIndex >= 0) {
          const actualCount = records[inconsistentRecordIndex].length;
          const direction = actualCount < expectedFieldCount ? "fewer" : "more";
          setBusy(false);
          setNotice(`CSV parsing stopped: record ${inconsistentRecordIndex + 1} has ${direction} fields than the header record. No partial data was loaded; your existing analysis remains unchanged. Correct the record and try again.`);
          return;
        }
        const data: RowData[] = records.slice(1).map((record) =>
          Object.fromEntries(headers.map((header, index) => [header, record[index] ?? ""])),
        );
        const clean = data.filter((row) => Object.values(row).some((value) => String(value ?? "").trim() !== ""));
        if (!clean.length) {
          setBusy(false);
          setNotice("This file has no usable data records. Your existing analysis remains unchanged.");
          return;
        }
        loadData(clean, file.name);
        setBusy(false);
      },
      error: () => {
        setBusy(false);
        setNotice("The browser could not read this CSV file. Your existing analysis remains unchanged.");
      },
    });
  }

  function reviewFinding(id: string) {
    setReviewed((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function clearCurrentWorkspace() {
    setRows([]);
    setColumns([]);
    setFilename("No file loaded");
    setFindings([]);
    setReviewed([]);
    setTab("All findings");
    setQuery("");
    setNotice("The saved investigation was cleared from this browser.");
  }

  async function exportWorkbook() {
    setExporting(true);
    try {
      const { buildWorkbookXlsx } = await import("@/lib/export-workbook");
      const bytes = buildWorkbookXlsx(rows, columns, findings);
      const blob = new Blob([new Uint8Array(bytes).buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const extensionlessName = filename.includes(".") ? filename.slice(0, filename.lastIndexOf(".")) : filename;
      const safeBase = extensionlessName.replace(/[^a-zA-Z0-9._-]/g, "_") || "data";
      anchor.href = url;
      anchor.download = `fixflow-${safeBase}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Excel workbook exported with Source data and Findings sheets. All values are stored as text to preserve identifiers and prevent formula execution.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The Excel workbook could not be created.");
    } finally {
      setExporting(false);
    }
  }

  const loaded = rows.length > 0;

  return (
    <main className="min-h-screen">
      <header className="border-b border-white/10 bg-[#0c0f16]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-300 text-slate-950"><Sparkles size={19} /></div>
            <div><div className="text-lg font-semibold tracking-tight">FIXFLOW</div><div className="text-[10px] uppercase tracking-[.24em] text-slate-500">Business data intelligence</div></div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/5 px-3 py-1.5 text-xs text-emerald-200"><ShieldCheck size={14} /> Private browser analysis</div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-10">
        <section className="mb-8 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 text-xs font-medium uppercase tracking-[.22em] text-emerald-300">Data quality workspace</div>
            <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">Make your data <span className="text-emerald-300">make sense.</span></h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-400">Find gaps, duplicates, unusual values and inconsistent formatting before they become business problems.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={restoring || busy} onClick={() => loadData(demoRows, "sample-transactions.csv")} className="rounded-xl border border-white/15 px-4 py-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5">Explore sample data</button>
            <button onClick={() => inputRef.current?.click()} disabled={busy || restoring} className="flex items-center gap-2 rounded-xl bg-emerald-300 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-200 disabled:opacity-60"><Upload size={16} /> {restoring ? "Restoring…" : busy ? "Analyzing…" : "Upload CSV"}</button>
            <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => { handleFile(event.target.files?.[0]); event.currentTarget.value = ""; }} />
          </div>
        </section>

        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.025] px-4 py-3 text-sm text-slate-400"><CircleHelp size={17} className="mt-0.5 shrink-0 text-emerald-300" /><p>{notice} <span className="text-slate-500">Your file is processed and saved locally in this browser; it is not uploaded to a server. Use Clear workspace to remove the saved copy.</span></p></div>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#11151e] p-5"><div className="text-xs text-slate-500">Records analyzed</div><div className="mt-3 text-3xl font-semibold text-white">{rows.length.toLocaleString()}</div><div className="mt-2 text-xs text-slate-500">{loaded ? filename : "Awaiting CSV upload"}</div><div className="mt-2 text-[11px] text-slate-500">{restoring ? "Restoring saved workspace…" : storageStatus}</div></div>
          <div className="rounded-2xl border border-rose-400/15 bg-[#11151e] p-5"><div className="flex items-center gap-2 text-xs text-slate-500"><span className="h-2 w-2 rounded-full bg-rose-400" /> High priority</div><div className="mt-3 text-3xl font-semibold text-rose-300">{counts.high}</div><div className="mt-2 text-xs text-slate-500">Requires careful review</div></div>
          <div className="rounded-2xl border border-amber-300/15 bg-[#11151e] p-5"><div className="flex items-center gap-2 text-xs text-slate-500"><span className="h-2 w-2 rounded-full bg-amber-300" /> Medium priority</div><div className="mt-3 text-3xl font-semibold text-amber-200">{counts.medium}</div><div className="mt-2 text-xs text-slate-500">Worth investigating</div></div>
          <div className="rounded-2xl border border-sky-300/15 bg-[#11151e] p-5"><div className="flex items-center gap-2 text-xs text-slate-500"><span className="h-2 w-2 rounded-full bg-sky-300" /> Low priority</div><div className="mt-3 text-3xl font-semibold text-sky-200">{counts.low}</div><div className="mt-2 text-xs text-slate-500">Consistency suggestions</div></div>
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#11151e]">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 p-5 sm:flex-row sm:items-center">
            <div><h2 className="font-semibold text-white">Investigation findings</h2><p className="mt-1 text-xs text-slate-500">{findings.length} observations · {reviewed.length} reviewed</p></div>
            <div className="flex flex-wrap gap-2">
              <button disabled={!loaded} onClick={() => downloadFile("fixflow-findings.csv", findingsToCsv(findings), "text/csv;charset=utf-8")} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40"><ArrowDownToLine size={14} /> Export findings</button>
              <button disabled={!loaded} onClick={() => downloadFile(`fixflow-source-${filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`, toCsv(rows, columns, true), "text/csv;charset=utf-8")} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40"><FileSpreadsheet size={14} /> Export safe source</button>
              {loaded && <button disabled={restoring || busy || exporting} onClick={clearCurrentWorkspace} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400 hover:bg-white/5 disabled:opacity-40">Clear workspace</button>}
              <button disabled={!loaded || exporting || busy} onClick={exportWorkbook} className="flex items-center gap-2 rounded-lg border border-emerald-300/20 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-300/5 disabled:opacity-40"><FileDown size={14} /> {exporting ? "Exporting workbook…" : "Export Excel workbook"}</button>
            </div>
            <p className="text-xs leading-5 text-slate-500">CSV exports prefix formula-like values with an apostrophe for spreadsheet safety. Spreadsheet apps may convert identifiers such as 00042; import identifier columns as Text to preserve leading zeros.</p>
          </div>
          <div className="flex flex-col gap-3 border-b border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1 rounded-xl bg-black/20 p-1">{(["All findings", "High priority", "Reviewed"] as Tab[]).map((item) => <button key={item} onClick={() => setTab(item)} className={`rounded-lg px-3 py-2 text-xs transition ${tab === item ? "bg-white/10 text-white" : "text-slate-500 hover:text-slate-200"}`}>{item}</button>)}</div>
            <label className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search findings…" className="w-44 bg-transparent text-slate-200 outline-none placeholder:text-slate-600" /></label>
          </div>
          {!loaded ? <div className="px-6 py-16 text-center"><div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-300/10 text-emerald-300"><FileSpreadsheet /></div><h3 className="font-medium text-white">Your investigation starts here</h3><p className="mx-auto mt-2 max-w-md text-sm text-slate-500">Upload a CSV or load the sample dataset to see evidence-backed data quality findings.</p><button onClick={() => loadData(demoRows, "sample-transactions.csv")} className="mt-5 text-sm font-medium text-emerald-300 hover:text-emerald-200">Load sample dataset →</button></div> : visible.length === 0 ? <div className="px-6 py-14 text-center text-sm text-slate-500">No findings match this view.</div> : <div className="divide-y divide-white/[.06]">{visible.map((finding) => {
            const isReviewed = reviewed.includes(finding.id);
            const tone = finding.severity === "high" ? "text-rose-300 bg-rose-300/10" : finding.severity === "medium" ? "text-amber-200 bg-amber-200/10" : "text-sky-200 bg-sky-200/10";
            return <article key={finding.id} className="grid gap-3 px-5 py-5 md:grid-cols-[minmax(0,1fr)_auto]">
              <div><div className="mb-2 flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${tone}`}>{finding.severity}</span><span className="text-xs font-medium text-slate-200">{finding.type}</span><span className="text-xs text-slate-600">CSV record {finding.row} · {finding.column}</span>{isReviewed && <span className="text-[10px] text-emerald-300">Reviewed</span>}</div><div className="text-sm text-slate-200">{finding.explanation}</div><div className="mt-2 break-words text-xs text-slate-500">Value: <span className="text-slate-300">{finding.value || "(blank)"}</span></div><div className="mt-2 text-xs leading-5 text-slate-500">Evidence: {finding.evidence}</div><div className="mt-2 text-xs leading-5 text-emerald-100/70">Suggested action: {finding.suggestion}</div></div>
              <button onClick={() => reviewFinding(finding.id)} className={`flex h-fit items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${isReviewed ? "border-emerald-300/20 text-emerald-200" : "border-white/10 text-slate-400 hover:border-white/25 hover:text-white"}`}>{isReviewed ? <><Check size={13} /> Reviewed</> : "Mark reviewed"}</button>
            </article>;
          })}</div>}
        </section>
        <footer className="mt-8 flex flex-col justify-between gap-2 border-t border-white/10 pt-5 text-[11px] text-slate-600 sm:flex-row"><span>FIXFLOW · Data quality workspace</span><span>Browser-based analysis · Findings are review signals, not automatic corrections.</span></footer>
      </div>
    </main>
  );
}
