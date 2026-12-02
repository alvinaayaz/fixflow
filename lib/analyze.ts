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

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase();

function fingerprint(row: RowData, columns: string[]): string {
  return JSON.stringify(columns.map((column) => normalize(String(row[column] ?? ""))));
}

export function analyzeRows(rows: RowData[], columns: string[]): Finding[] {
  const findings: Finding[] = [];
  const seen = new Map<string, number>();
  const formatting = new Map<string, Map<string, Set<number>>>();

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
          evidence: `Row ${rowNumber}, column ${column}: blank value.`,
        });
      }

      const cleaned = raw.trim().replace(/\s+/g, " ");
      if (cleaned && cleaned !== raw) {
        const key = column.toLocaleLowerCase();
        const variants = formatting.get(key) ?? new Map<string, Set<number>>();
        const rowsForVariant = variants.get(cleaned) ?? new Set<number>();
        rowsForVariant.add(rowNumber);
        variants.set(cleaned, rowsForVariant);
        formatting.set(key, variants);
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
        explanation: `This record matches row ${previous} after trimming whitespace and normalizing case.`,
        suggestion: "Compare both source records before deciding whether one should be removed.",
        evidence: `Rows ${previous} and ${rowNumber} have identical normalized values across ${columns.length} columns.`,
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
        const lower = Math.floor(position);
        const upper = Math.ceil(position);
        return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
      };
      const q1 = quantile(0.25);
      const q3 = quantile(0.75);
      const iqr = q3 - q1;
      const lower = q1 - 1.5 * iqr;
      const upper = q3 + 1.5 * iqr;
      rows.forEach((row, index) => {
        const value = Number(String(row[column] ?? "").trim());
        if (String(row[column] ?? "").trim() && Number.isFinite(value) && (value < lower || value > upper)) {
          findings.push({
            id: `outlier-${index}-${column}`,
            severity: "medium",
            type: "Numeric outlier",
            row: index + 2,
            column,
            value: String(row[column]),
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
      const trimmed = raw.trim().replace(/\s+/g, " ");
      if (!trimmed) return;
      const normalized = trimmed.toLocaleLowerCase();
      const variants = groups.get(normalized) ?? new Map<string, number[]>();
      const indexes = variants.get(trimmed) ?? [];
      indexes.push(index + 2);
      variants.set(trimmed, indexes);
      groups.set(normalized, variants);
    });
    for (const variants of groups.values()) {
      if (variants.size < 2) continue;
      const evidence = [...variants.entries()].map(([value, rowNums]) => `"${value}" (rows ${rowNums.join(", ")})`).join("; ");
      for (const [value, rowNums] of variants) {
        for (const rowNumber of rowNums) {
          findings.push({
            id: `format-${column}-${rowNumber}-${value}`,
            severity: "low",
            type: "Formatting inconsistency",
            row: rowNumber,
            column,
            value,
            explanation: `This value has a case or spacing variant elsewhere in the same column.`,
            suggestion: "Review whether these variants represent the same value, then standardize consistently.",
            evidence,
          });
        }
      }
    }
  }

  return findings.sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.severity] - ({ high: 0, medium: 1, low: 2 }[b.severity]) || a.row - b.row);
}

function safeSpreadsheetCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = "'" + text;
  return text;
}

export function toCsv(rows: RowData[], columns: string[], protectFormulas = false): string {
  const encode = (value: unknown) => {
    const text = protectFormulas ? safeSpreadsheetCell(value) : String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [
    columns.map(encode).join(","),
    ...rows.map((row) => columns.map((column) => encode(row[column] ?? "")).join(",")),
  ].join("\r\n");
}

export function findingsToCsv(findings: Finding[]): string {
  const columns = ["ID", "Severity", "Type", "Row", "Column", "Value", "Explanation", "Evidence", "Suggested action"];
  const rows = findings.map((finding) => [
    finding.id, finding.severity, finding.type, finding.row, finding.column,
    finding.value, finding.explanation, finding.evidence, finding.suggestion,
  ]);
  return [columns, ...rows].map((row) => row.map((value) => {
    const safe = safeSpreadsheetCell(value);
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
}
