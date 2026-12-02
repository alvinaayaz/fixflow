import assert from "node:assert/strict";
import Papa from "papaparse";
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
assert.ok(findings.some((item) => item.type === "Duplicate record" && item.row === 6 && item.evidence.includes("Rows 2 and 6")));

const caseVariants = analyzeRows([{ customer: "Acme Ltd" }, { customer: "ACME LTD" }], ["customer"]);
assert.equal(caseVariants.filter((item) => item.type === "Formatting inconsistency").length, 2);

const outlierRows: RowData[] = [1, 2, 2, 3, 3, 4, 4, 100].map((amount) => ({ amount: String(amount) }));
assert.ok(analyzeRows(outlierRows, ["amount"]).some((item) => item.type === "Numeric outlier" && item.row === 9));

const formulaRows: RowData[] = [{ customer: "=HYPERLINK(\"https://bad.example\")", amount: "1", category: "+SUM(1,1)" }];
const safeCsv = toCsv(formulaRows, columns, true);
assert.ok(safeCsv.includes("'=HYPERLINK"));
assert.ok(safeCsv.includes("'+SUM"));
assert.ok(!safeCsv.includes("\r\n=HYPERLINK"));

const dangerousHeader = "=HYPERLINK(\"https://bad.example\")";
const headerSafeCsv = toCsv([{ [dangerousHeader]: "safe" }], [dangerousHeader], true);
assert.ok(headerSafeCsv.startsWith('"\'=HYPERLINK'));
assert.ok(toCsv([{ amount: "-120.50" }], ["amount"], true).includes('"-120.50"'));
assert.ok(toCsv([{ amount: "-1+2" }], ["amount"], true).includes('"\'-1+2"'));
assert.ok(toCsv([{ amount: "\t=1+1" }], ["amount"], true).includes('"\'\t=1+1"'));

const roundTripRows: RowData[] = [{ customer: 'ACME, "North"', amount: "-42", category: "line 1\nline 2" }];
const roundTripCsv = toCsv(roundTripRows, columns, false);
const roundTrip = Papa.parse<RowData>(roundTripCsv, { header: true, skipEmptyLines: true });
assert.deepEqual(roundTrip.data, roundTripRows);
assert.equal(roundTrip.errors.length, 0);

const duplicateHeaderParse = Papa.parse<Record<string, string>>("name, name\nA,B", {
  header: true,
  transformHeader: (header) => header.trim(),
});
assert.ok(Object.keys(duplicateHeaderParse.meta.renamedHeaders ?? {}).length > 0);

const blankHeaderParse = Papa.parse<Record<string, string>>(",amount\nA,2", { header: true });
assert.ok((blankHeaderParse.meta.fields ?? []).some((header) => !header.trim()));

const malformedParse = Papa.parse<Record<string, string>>('customer,amount\nAcme,10,unexpected', { header: true });
assert.ok(malformedParse.errors.length > 0);

const whitespaceVariants = analyzeRows([{ customer: "North Star" }, { customer: "  north   star " }], ["customer"]);
assert.equal(whitespaceVariants.filter((item) => item.type === "Formatting inconsistency").length, 2);

const unsafeFinding = { ...findings[0], column: "=1+1", value: "@SUM(A1:A2)" };
const safeReport = findingsToCsv([unsafeFinding]);
assert.ok(safeReport.includes('"\'=1+1"'));
assert.ok(safeReport.includes('"\'@SUM(A1:A2)"'));

const report = findingsToCsv(findings);
assert.ok(report.startsWith('"ID","Severity","Type"'));
assert.ok(report.includes('"Suggested action"'));

const collisionRows: RowData[] = [{ a: "ab", b: "c" }, { a: "a", b: "bc" }];
assert.equal(analyzeRows(collisionRows, ["a", "b"]).filter((item) => item.type === "Duplicate record").length, 0);

console.log("Analyzer and CSV integrity regression checks passed.");
