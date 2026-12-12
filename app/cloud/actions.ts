"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { Finding, RowData } from "@/lib/analyze";

const MAX_PAYLOAD_BYTES = 3 * 1024 * 1024;
const MAX_ROWS = 50_000;
const MAX_COLUMNS = 200;
const MAX_FINDINGS = 100_000;

export type CloudInvestigationInput = {
  name: string;
  sourceFilename: string;
  columns: string[];
  rows: RowData[];
  findings: Finding[];
  reviewed: string[];
};

export type CloudActionResult =
  | { ok: true; id: string; version: number }
  | { ok: false; error: string };

function validateInput(value: unknown): CloudInvestigationInput | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<CloudInvestigationInput>;
  if (typeof item.name !== "string" || !item.name.trim() || item.name.length > 80) return null;
  if (typeof item.sourceFilename !== "string" || !item.sourceFilename.trim() || item.sourceFilename.length > 255) return null;
  if (!Array.isArray(item.columns) || item.columns.length < 1 || item.columns.length > MAX_COLUMNS) return null;
  if (!item.columns.every((column) => typeof column === "string" && column.length > 0 && column.length <= 255)) return null;
  if (new Set(item.columns).size !== item.columns.length) return null;
  if (!Array.isArray(item.rows) || item.rows.length < 1 || item.rows.length > MAX_ROWS) return null;
  if (!item.rows.every((row) => row && typeof row === "object" && !Array.isArray(row)
    && Object.keys(row).length === item.columns!.length
    && item.columns!.every((column) => typeof (row as Record<string, unknown>)[column] === "string"))) return null;
  if (!Array.isArray(item.findings) || item.findings.length > MAX_FINDINGS) return null;
  const validSeverities = new Set(["high", "medium", "low"]);
  const validTypes = new Set(["Missing value", "Duplicate record", "Numeric outlier", "Formatting inconsistency"]);
  if (!item.findings.every((finding) => finding && typeof finding === "object"
    && typeof finding.id === "string" && finding.id.length <= 512
    && validSeverities.has(finding.severity) && validTypes.has(finding.type)
    && Number.isInteger(finding.row) && finding.row >= 1 && finding.row <= item.rows!.length + 1
    && typeof finding.column === "string" && finding.column.length <= 255
    && typeof finding.value === "string" && finding.value.length <= 10_000
    && typeof finding.explanation === "string" && finding.explanation.length <= 2_000
    && typeof finding.suggestion === "string" && finding.suggestion.length <= 2_000
    && typeof finding.evidence === "string" && finding.evidence.length <= 4_000)) return null;
  if (!Array.isArray(item.reviewed) || item.reviewed.length > MAX_FINDINGS
    || !item.reviewed.every((id) => typeof id === "string" && id.length <= 512)) return null;

  const normalized: CloudInvestigationInput = {
    name: item.name.trim(),
    sourceFilename: item.sourceFilename,
    columns: item.columns,
    rows: item.rows,
    findings: item.findings,
    reviewed: [...new Set(item.reviewed)],
  };
  if (new TextEncoder().encode(JSON.stringify(normalized)).byteLength > MAX_PAYLOAD_BYTES) return null;
  return normalized;
}

export async function saveInvestigationToCloud(value: unknown): Promise<CloudActionResult> {
  const payload = validateInput(value);
  if (!payload) return { ok: false, error: "This investigation is invalid or exceeds the 3 MB cloud-save limit. Nothing was uploaded." };

  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return { ok: false, error: "Sign in before saving an investigation to the cloud." };

    const { data, error } = await supabase.from("investigations").insert({
      owner_id: user.id,
      name: payload.name,
      source_filename: payload.sourceFilename,
      columns: payload.columns,
      rows: payload.rows,
      findings: payload.findings,
      reviewed: payload.reviewed,
    }).select("id, version").single();

    if (error || !data) return { ok: false, error: "Cloud save failed. Your browser copy is unchanged." };
    return { ok: true, id: data.id, version: Number(data.version) };
  } catch {
    return { ok: false, error: "Cloud saving is not configured or is temporarily unavailable. Your browser copy is unchanged." };
  }
}

export async function listCloudInvestigations() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return { ok: false as const, items: [] };
    const { data, error } = await supabase.from("investigations")
      .select("id, name, source_filename, version, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) return { ok: false as const, items: [] };
    return { ok: true as const, items: data ?? [] };
  } catch {
    return { ok: false as const, items: [] };
  }
}

export async function removeCloudInvestigation(id: string) {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { ok: false, error: "Invalid cloud investigation ID." };
  }
  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return { ok: false, error: "Sign in to manage cloud investigations." };
    const { data, error } = await supabase.from("investigations").delete()
      .eq("id", id).eq("owner_id", user.id).select("id").maybeSingle();
    if (error) return { ok: false, error: "Cloud copy could not be deleted." };
    if (!data) return { ok: false, error: "Cloud copy not found or no longer available." };
    return { ok: true };
  } catch {
    return { ok: false, error: "Cloud storage is not configured or is temporarily unavailable." };
  }
}


export async function removeCloudInvestigationFromAccount(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const result = await removeCloudInvestigation(id);
  if (result.ok) revalidatePath("/account");
}


export async function getCloudInvestigation(id: string) {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { ok: false as const, error: "Invalid cloud investigation ID." };
  }
  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return { ok: false as const, error: "Sign in to open cloud investigations." };
    const { data, error } = await supabase.from("investigations")
      .select("id, name, source_filename, columns, rows, findings, reviewed, version, created_at")
      .eq("id", id).eq("owner_id", user.id).maybeSingle();
    if (error || !data) return { ok: false as const, error: "Cloud copy not found or no longer available." };
    const payload = validateInput({
      name: data.name,
      sourceFilename: data.source_filename,
      columns: data.columns,
      rows: data.rows,
      findings: data.findings,
      reviewed: data.reviewed,
    });
    if (!payload) return { ok: false as const, error: "This cloud copy failed data validation and was not imported." };
    return { ok: true as const, item: { ...payload, id: data.id, version: Number(data.version), createdAt: data.created_at } };
  } catch {
    return { ok: false as const, error: "Cloud storage is not configured or is temporarily unavailable." };
  }
}

export async function updateCloudInvestigation(id: string, expectedVersion: number, value: unknown): Promise<CloudActionResult> {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
    return { ok: false, error: "Invalid cloud revision. Reload the cloud copy before saving changes." };
  }
  const payload = validateInput(value);
  if (!payload) return { ok: false, error: "This investigation is invalid or exceeds the 3 MB cloud-save limit. Nothing was uploaded." };
  try {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return { ok: false, error: "Sign in before updating a cloud investigation." };
    const { data, error } = await supabase.from("investigations").update({
      name: payload.name,
      source_filename: payload.sourceFilename,
      columns: payload.columns,
      rows: payload.rows,
      findings: payload.findings,
      reviewed: payload.reviewed,
    }).eq("id", id).eq("owner_id", user.id).eq("version", expectedVersion)
      .select("id, version").maybeSingle();
    if (error) return { ok: false, error: "Cloud update failed. Your browser copy remains unchanged." };
    if (!data) return { ok: false, error: "Revision conflict: this cloud copy changed elsewhere. Reload the latest cloud copy before trying again." };
    return { ok: true, id: data.id, version: Number(data.version) };
  } catch {
    return { ok: false, error: "Cloud storage is not configured or is temporarily unavailable." };
  }
}
