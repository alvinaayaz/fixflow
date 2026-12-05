export type RowData = Record<string, string>;

export type Severity = "high" | "medium" | "low";
export type FindingType = "Missing value" | "Duplicate record" | "Numeric outlier" | "Formatting inconsistency";

export interface Finding {
  id: string;
  severity: Severity;
  type: FindingType;
  row: number;
  column: string;
  value: string;
  explanation: string;
  suggestion: string;
  evidence: string;
}

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

function fingerprint(row: RowData, columns: string[]): string {
  return JSON.stringify(columns.map((column) => normalize(String(row[column] ?? ""))));
}

export function analyzeRows(rows: RowData[], columns: string[]): Finding[] {
  const findings: Finding[] = [];
  const seen = new Map<string, number>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    for (const column of columns) {
      const raw = String(row[column] ?? "");
      if (!raw.trim()) {
        findings.push({
          id: `missing-${index}-${column}`,
          severity: "high",
          type: "Missing value",
          row: rowNumber,
          column,
          value: raw,
          explanation: `The ${column} field is empty for this record.`,
          suggestion: "Review the source record and fill this value if it is required.",
          evidence: `CSV record ${rowNumber}, column ${column}: blank value.`,
        });
      }
    }

    const key = fingerprint(row, columns);
    const previous = seen.get(key);
    if (previous !== undefined) {
      findings.push({
        id: `duplicate-${index}-${previous}`,
        severity: "high",
        type: "Duplicate record",
        row: rowNumber,
        column: "Entire row",
        value: columns.map((column) => row[column] ?? "").join(" | "),
        explanation: `This record matches CSV record ${previous} after trimming whitespace and normalizing case.`,
        suggestion: "Compare both source records before deciding whether one should be removed.",
        evidence: `CSV records ${previous} and ${rowNumber} have identical normalized values across ${columns.length} columns.`,
      });
    } else {
      seen.set(key, rowNumber);
    }
  });

  for (const column of columns) {
    const values = rows.map((row) => String(row[column] ?? "").trim()).filter(Boolean);
    const numeric = values.map(Number).filter((value) => Number.isFinite(value));
    if (numeric.length >= 5 && numeric.length / values.length >= 0.8) {
      const sorted = [...numeric].sort((a, b) => a - b);
      const quantile = (p: number) => {
        const position = (sorted.length - 1) * p;
        const lowerIndex = Math.floor(position);
        const upperIndex = Math.ceil(position);
        return sorted[lowerIndex] + (sorted[upperIndex] - sorted[lowerIndex]) * (position - lowerIndex);
      };
      const q1 = quantile(0.25);
      const q3 = quantile(0.75);
      const iqr = q3 - q1;
      const lower = q1 - 1.5 * iqr;
      const upper = q3 + 1.5 * iqr;
      rows.forEach((row, index) => {
        const raw = String(row[column] ?? "").trim();
        const value = Number(raw);
        if (raw && Number.isFinite(value) && (value < lower || value > upper)) {
          findings.push({
            id: `outlier-${index}-${column}`,
            severity: "medium",
            type: "Numeric outlier",
            row: index + 2,
            column,
            value: raw,
            explanation: `This value is outside the IQR screening range (${lower.toFixed(2)} to ${upper.toFixed(2)}).`,
            suggestion: "Verify this value against the original record; an outlier is a review signal, not proof of an error.",
            evidence: `IQR bounds: ${lower.toFixed(2)}–${upper.toFixed(2)} based on ${numeric.length} numeric values.`,
          });
        }
      });
    }
  }

  for (const column of columns) {
    const groups = new Map<string, Map<string, number[]>>();
    rows.forEach((row, index) => {
      const raw = String(row[column] ?? "");
      if (!raw.trim()) return;
      const normalized = normalize(raw);
      const variants = groups.get(normalized) ?? new Map<string, number[]>();
      const indexes = variants.get(raw) ?? [];
      indexes.push(index + 2);
      variants.set(raw, indexes);
      groups.set(normalized, variants);
    });
    for (const variants of groups.values()) {
      if (variants.size < 2) continue;
      const evidence = [...variants.entries()].map(([value, rowNums]) => `"${value}" (CSV records ${rowNums.join(", ")})`).join("; ");
      for (const [value, rowNums] of variants) {
        for (const rowNumber of rowNums) {
          findings.push({
            id: `format-${column}-${rowNumber}`,
            severity: "low",
            type: "Formatting inconsistency",
            row: rowNumber,
            column,
            value,
            explanation: "This value differs in capitalization or whitespace from another value that normalizes to the same text.",
            suggestion: "Review whether these variants represent the same value, then standardize consistently.",
            evidence,
          });
        }
      }
    }
  }

  const priority: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
  return findings.sort((a, b) => priority[a.severity] - priority[b.severity] || a.row - b.row);
}

function safeSpreadsheetCell(value: unknown): string {
  const text = String(value ?? "");
  const trimmed = text.trim();
  // Preserve ordinary negative numeric values while neutralizing formula-like text.
  const isNegativeNumber = /^-(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed);
  if (!isNegativeNumber && /^[\s\u0000-\u001F]*[-=+@]/u.test(text)) {
    return "'" + text;
  }
  return text;
}

export function toCsv(rows: RowData[], columns: string[], protectFormulas = false): string {
  const encode = (value: unknown) => {
    const text = protectFormulas ? safeSpreadsheetCell(value) : String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [
    columns.map((column) => encode(protectFormulas ? safeSpreadsheetCell(column) : column)).join(","),
    ...rows.map((row) => columns.map((column) => encode(row[column] ?? "")).join(",")),
  ].join("\r\n");
}

export function findingsToCsv(findings: Finding[]): string {
  const columns = ["ID", "Severity", "Type", "CSV record", "Column", "Value", "Explanation", "Evidence", "Suggested action"];
  const rows = findings.map((finding) => [
    finding.id, finding.severity, finding.type, finding.row, finding.column,
    finding.value, finding.explanation, finding.evidence, finding.suggestion,
  ]);
  return [columns, ...rows].map((row) => row.map((value) => {
    const safe = safeSpreadsheetCell(value);
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
}
