import type { Finding, RowData } from "@/lib/analyze";

export interface SavedWorkspace {
  rows: RowData[];
  columns: string[];
  filename: string;
  findings: Finding[];
  reviewed: string[];
  savedAt: string;
}

const DATABASE_NAME = "fixflow-local-workspace";
const DATABASE_VERSION = 1;
const STORE_NAME = "workspace";
const CURRENT_KEY = "current";

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("This browser does not support local workspace storage."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local workspace storage."));
    request.onblocked = () => reject(new Error("Local workspace storage is blocked by another open tab."));
  });
}

function isSavedWorkspace(value: unknown): value is SavedWorkspace {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SavedWorkspace>;
  return Array.isArray(candidate.rows)
    && candidate.rows.every((row) => row && typeof row === "object" && Object.values(row).every((cell) => typeof cell === "string"))
    && Array.isArray(candidate.columns)
    && candidate.columns.every((column) => typeof column === "string")
    && typeof candidate.filename === "string"
    && Array.isArray(candidate.findings)
    && Array.isArray(candidate.reviewed)
    && candidate.reviewed.every((id) => typeof id === "string")
    && typeof candidate.savedAt === "string";
}

export async function loadWorkspace(): Promise<SavedWorkspace | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(CURRENT_KEY);
    let result: unknown = null;
    request.onsuccess = () => { result = request.result ?? null; };
    request.onerror = () => reject(request.error ?? new Error("Could not read the saved workspace."));
    transaction.oncomplete = () => {
      database.close();
      resolve(isSavedWorkspace(result) ? result : null);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not read the saved workspace."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Reading the saved workspace was interrupted."));
    };
  });
}

export async function saveWorkspace(workspace: SavedWorkspace): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(workspace, CURRENT_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not save the workspace in this browser."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Saving the workspace was interrupted."));
    };
  });
}

export async function clearWorkspace(): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(CURRENT_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not clear the saved workspace."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Clearing the workspace was interrupted."));
    };
  });
}
