import assert from "node:assert/strict";
import { buildWorkbookXlsx } from "../lib/export-workbook";
import type { Finding, RowData } from "../lib/analyze";

const rows: RowData[] = [{
  customer: 'ACME, "North" & Sons',
  account_id: "00042",
  notes: "first line\nsecond line",
  formula: '=HYPERLINK("https://example.invalid")',
  markup: "<tag>value</tag>",
}];
const columns = ["customer", "account_id", "notes", "formula", "markup"];
const findings: Finding[] = [{
  id: "missing-1-customer",
  severity: "high",
  type: "Missing value",
  row: 3,
  column: "customer",
  value: "",
  explanation: "A required field is blank.",
  suggestion: "Check the original record.",
  evidence: "CSV record 3, column customer: blank value.",
}];

const workbook = buildWorkbookXlsx(rows, columns, findings);
assert.equal(workbook[0], 0x50);
assert.equal(workbook[1], 0x4B);


function crc32(bytes: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
\nfunction readStoredEntries(zip: Uint8Array): Map<string, string> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const decoder = new TextDecoder();
  const files = new Map<string, string>();
  let offset = 0;
  while (view.getUint32(offset, true) === 0x04034B50) {
    const method = view.getUint16(offset + 8, true);
    assert.equal(method, 0, "workbook ZIP entries should use the supported stored method");
    const size = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const name = decoder.decode(zip.subarray(offset + 30, offset + 30 + nameLength));
    const dataStart = offset + 30 + nameLength + extraLength;
    const data = zip.subarray(dataStart, dataStart + size);
    assert.equal(crc32(data), view.getUint32(offset + 14, true), `CRC must match for ${name}`);
    const content = decoder.decode(data);
    files.set(name, content);
    offset = dataStart + size;
  }
  assert.equal(view.getUint32(offset, true), 0x02014B50, "central directory should follow local entries");
  assert.equal(view.getUint32(zip.length - 22, true), 0x06054B50, "ZIP end record should be present");
  return files;
}

const files = readStoredEntries(workbook);
assert.equal(files.size, 6);
assert.ok(files.has("[Content_Types].xml"));
assert.ok(files.has("xl/workbook.xml"));
assert.match(files.get("xl/workbook.xml") ?? "", /sheet name="Source data"/);
assert.match(files.get("xl/workbook.xml") ?? "", /sheet name="Findings"/);

const source = files.get("xl/worksheets/sheet1.xml") ?? "";
assert.match(source, /<c r="B2" t="inlineStr">/);
assert.match(source, /<t xml:space="preserve">00042<\/t>/, "leading-zero identifiers must be stored as text");
assert.match(source, /&lt;tag&gt;value&lt;\/tag&gt;/, "XML metacharacters must be escaped");
assert.match(source, /ACME, &quot;North&quot; &amp; Sons/);
assert.match(source, /first line\nsecond line/);
assert.match(source, /=HYPERLINK/, "formula-like content should remain a literal string");
assert.doesNotMatch(source, /<f[ >]/, "no cell should contain an executable formula");

const report = files.get("xl/worksheets/sheet2.xml") ?? "";
assert.match(report, /CSV record/);
assert.match(report, /<t xml:space="preserve">3<\/t>/);
assert.match(report, /A required field is blank/);

assert.throws(
  () => buildWorkbookXlsx(rows, Array.from({ length: 16_385 }, (_, index) => `C${index}`), findings),
  /16,384 columns/,
);

console.log("XLSX workbook export integrity checks passed.");
