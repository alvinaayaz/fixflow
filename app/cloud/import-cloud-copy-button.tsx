"use client";

import { useState } from "react";
import { getCloudInvestigation } from "@/app/cloud/actions";
import { saveWorkspace } from "@/lib/workspace-storage";

export function ImportCloudCopyButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function importCopy() {
    setBusy(true);
    setMessage("");
    try {
      const result = await getCloudInvestigation(id);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      const now = new Date().toISOString();
      await saveWorkspace({
        id: crypto.randomUUID(),
        name: result.item.name,
        filename: result.item.sourceFilename,
        columns: result.item.columns,
        rows: result.item.rows,
        findings: result.item.findings,
        reviewed: result.item.reviewed,
        createdAt: now,
        savedAt: now,
      });
      setMessage("Imported as a new browser-local investigation. The cloud copy was not changed.");
      window.location.assign("/");
    } catch {
      setMessage("The cloud copy could not be imported. Your existing browser investigations are unchanged.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={importCopy} disabled={busy}
        className="shrink-0 rounded-md border border-emerald-300/20 px-2 py-1.5 text-xs text-emerald-200 hover:bg-emerald-300/10 disabled:opacity-50">
        {busy ? "Importing…" : "Import local copy"}
      </button>
      {message && <p role="status" className="basis-full text-xs text-slate-400">{message}</p>}
    </div>
  );
}
