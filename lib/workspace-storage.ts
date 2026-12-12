import type { Finding, RowData } from "@/lib/analyze";

export interface SavedWorkspace {
  id: string;
  name: string;
  rows: RowData[];
  columns: string[];
  filename: string;
  findings: Finding[];
  reviewed: string[];
  createdAt: string;
  savedAt: string;
}

const DATABASE_NAME = "fixflow-local-workspace";
const DATABASE_VERSION = 2;
const STORE_NAME = "investigations";
const LEGACY_STORE_NAME = "workspace";

function isSavedWorkspace(value: unknown): value is SavedWorkspace {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SavedWorkspace>;
  return typeof candidate.id === "string"
    && typeof candidate.name === "string"
    && Array.isArray(candidate.rows)
    && candidate.rows.every((row) => row && typeof row === "object" && Object.values(row).every((cell) => typeof cell === "string"))
    && Array.isArray(candidate.columns)
    && candidate.columns.every((column) => typeof column === "string")
    && typeof candidate.filename === "string"
    && Array.isArray(candidate.findings)
    && Array.isArray(candidate.reviewed)
    && candidate.reviewed.every((id) => typeof id === "string")
    && typeof candidate.createdAt === "string"
    && typeof candidate.savedAt === "string";
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("This browser does not support local investigation storage."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = (event) => {
      const database = request.result;
      const transaction = request.transaction;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }

      // Preserve the single-workspace data created by earlier FIXFLOW versions.
      if (event.oldVersion < 2 && database.objectStoreNames.contains(LEGACY_STORE_NAME) && transaction) {
        const legacyRequest = transaction.objectStore(LEGACY_STORE_NAME).get("current");
        legacyRequest.onsuccess = () => {
          const legacy = legacyRequest.result as Partial<SavedWorkspace> | undefined;
          if (!legacy || !Array.isArray(legacy.rows) || !Array.isArray(legacy.columns)) return;
          const now = new Date().toISOString();
          const migrated: SavedWorkspace = {
            id: "investigation-legacy-workspace",
            name: typeof legacy.filename === "string" ? (legacy.filename.includes(".") ? legacy.filename.slice(0, legacy.filename.lastIndexOf(".")) : legacy.filename) : "Imported investigation",
            rows: legacy.rows as RowData[],
            columns: legacy.columns as string[],
            filename: typeof legacy.filename === "string" ? legacy.filename : "Imported data.csv",
            findings: Array.isArray(legacy.findings) ? legacy.findings as Finding[] : [],
            reviewed: Array.isArray(legacy.reviewed) ? legacy.reviewed as string[] : [],
            createdAt: typeof legacy.savedAt === "string" ? legacy.savedAt : now,
            savedAt: typeof legacy.savedAt === "string" ? legacy.savedAt : now,
          };
          transaction.objectStore(STORE_NAME).put(migrated);
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local investigation storage."));
    request.onblocked = () => reject(new Error("Local investigation storage is blocked by another open tab."));
  });
}

export async function listWorkspaces(): Promise<SavedWorkspace[]> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();
    let result: unknown[] = [];
    request.onsuccess = () => { result = request.result ?? []; };
    request.onerror = () => reject(request.error ?? new Error("Could not list saved investigations."));
    transaction.oncomplete = () => {
      database.close();
      resolve(result.filter(isSavedWorkspace).sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not list saved investigations."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Listing saved investigations was interrupted."));
    };
  });
}

export async function loadWorkspace(id: string): Promise<SavedWorkspace | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(id);
    let result: unknown = null;
    request.onsuccess = () => { result = request.result ?? null; };
    request.onerror = () => reject(request.error ?? new Error("Could not open the saved investigation."));
    transaction.oncomplete = () => {
      database.close();
      resolve(isSavedWorkspace(result) ? result : null);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not open the saved investigation."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Opening the saved investigation was interrupted."));
    };
  });
}

export async function saveWorkspace(workspace: SavedWorkspace): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(workspace);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not save this investigation in the browser."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Saving this investigation was interrupted."));
    };
  });
}

export async function deleteWorkspace(id: string): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not delete this investigation."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Deleting this investigation was interrupted."));
    };
  });
}
