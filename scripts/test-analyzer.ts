import assert from "node:assert/strict";
import { analyzeRows, findingsToCsv, toCsv, type RowData } from "../lib/analyze";

const columns = ["customer", "amount", "category"];
const rows: RowData[] = [
  { customer: "Acme Ltd", amount: "120", category: "Software" },
  { customer: "Northstar Inc", amount: "95", category: "Hardware" },
  { customer: "", amount: "110", category: "Services" },
  { customer: "Green Field Co", amount: "", category: "Services" },
  { customer: "Acme Ltd", amount: "120", category: "Software" },
];

const findings = analyzeRows(rows, columns);
assert.equal(findings.filter((item) => item.type === "Missing value").length, 2);
assert.equal(findings.filter((item) => item.type === "Duplicate record").length, 1);
assert.ok(findings.some((item) => item.type === "Missing value" && item.row === 4 && item.column === "customer"));
assert.ok(findings.some((item) => item.type === "Missing value" && item.row === 5 && item.column === "amount"));
assert.ok(findings.some((item) => item.type === "Duplicate record" && item.row === 6 && item.evidence.includes("row 2")));

const caseVariants = analyzeRows([{ customer: "Acme Ltd" }, { customer: "ACME LTD" }], ["customer"]);
assert.equal(caseVariants.filter((item) => item.type === "Formatting inconsistency").length, 2);

const outlierRows: RowData[] = [1, 2, 2, 3, 3, 4, 4, 100].map((amount) => ({ amount: String(amount) }));
assert.ok(analyzeRows(outlierRows, ["amount"]).some((item) => item.type === "Numeric outlier" && item.row === 9));

const formulaRows: RowData[] = [{ customer: "=HYPERLINK(\"https://bad.example\")", amount: "1", category: "+SUM(1,1)" }];
const safeCsv = toCsv(formulaRows, columns, true);
if (!safeCsv.includes("'=HYPERLINK")) throw new Error(`Formula prefix missing in source export: ${JSON.stringify(safeCsv)}`);
if (!safeCsv.includes("'+SUM")) throw new Error(`Formula prefix missing for plus-prefixed cell: ${JSON.stringify(safeCsv)}`);
if (safeCsv.includes("\r\n=HYPERLINK")) throw new Error("Formula-like source cell was not safely quoted.");

const report = findingsToCsv(findings);
assert.ok(report.startsWith('"ID","Severity","Type"'));
assert.ok(report.includes('"Suggested action"'));

const collisionRows: RowData[] = [{ a: "ab", b: "c" }, { a: "a", b: "bc" }];
assert.equal(analyzeRows(collisionRows, ["a", "b"]).filter((item) => item.type === "Duplicate record").length, 0);

console.log("8 behavioral analyzer assertions passed.");
