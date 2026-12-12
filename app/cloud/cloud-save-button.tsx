"use client";

import { useState } from "react";
import { saveInvestigationToCloud, type CloudInvestigationInput } from "@/app/cloud/actions";

export function CloudSaveButton({ investigation }: { investigation: CloudInvestigationInput }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [savedId, setSavedId] = useState("");

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const result = await saveInvestigationToCloud(investigation);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setSavedId(result.id);
      setMessage("A separate private cloud copy was saved. Your browser copy remains unchanged.");
    } catch {
      setMessage("Cloud save failed. Your browser copy remains unchanged.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={save}
        disabled={saving || Boolean(savedId)}
        className="rounded-lg border border-emerald-300/30 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-300/5 disabled:opacity-50"
      >
        {saving ? "Saving cloud copy…" : savedId ? "Cloud copy saved" : "Save separate cloud copy"}
      </button>
      {message && <p role="status" className="basis-full text-xs text-slate-400">{message}</p>}
    </div>
  );
}
