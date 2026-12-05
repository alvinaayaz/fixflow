import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import Papa from "papaparse";

test("sample dataset produces findings and supports review", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /make your data/i })).toBeVisible();

  await page.getByRole("button", { name: "Explore sample data" }).click();
  await expect(page.getByText("Loaded 6 records", { exact: false })).toBeVisible();
  await expect(page.getByText("Investigation findings")).toBeVisible();
  await expect(page.getByText("Missing value").first()).toBeVisible();

  await page.getByRole("button", { name: "Mark reviewed" }).first().click();
  await page.getByRole("button", { name: "Reviewed", exact: true }).first().click();
  await expect(page.getByText("Reviewed", { exact: true }).first()).toBeVisible();
});

test("CSV upload reports findings and exports a report", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "browser-check.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("customer,amount\nAcme,10\n,20\nAcme,10\n"),
  });

  await expect(page.getByText("Loaded 3 records", { exact: false })).toBeVisible();
  await expect(page.getByText("Missing value").first()).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export findings" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("fixflow-findings.csv");
});

test("duplicate headers are rejected before analysis", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "duplicate-headers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("name, name\nAcme,ACME\n"),
  });
  await expect(page.getByText(/duplicate column names/i)).toBeVisible();
  await expect(page.getByText("0", { exact: true }).first()).toBeVisible();
});

test("malformed CSV is rejected without loading partial rows", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "malformed.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('customer,amount\nAcme,10,unexpected'),
  });
  await expect(page.getByText(/CSV parsing stopped/i)).toBeVisible();
  await expect(page.getByText("0", { exact: true }).first()).toBeVisible();
});

test("blank column headers are rejected before analysis", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "blank-header.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(",amount\nAcme,10\n"),
  });
  await expect(page.getByText(/non-empty header/i)).toBeVisible();
  await expect(page.getByText("0", { exact: true }).first()).toBeVisible();
});

test("rows with missing fields are rejected without partial analysis", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "short-row.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("customer,amount\nAcme\n"),
  });
  await expect(page.getByText(/CSV parsing stopped:/i)).toBeVisible();
  await expect(page.getByText("0", { exact: true }).first()).toBeVisible();
});


test("quoted multiline cells and blank lines keep CSV record references stable", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "multiline-and-blank-lines.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('customer,notes\nAcme,"first line\nsecond line"\nBeta,\n'),
  });
  await expect(page.getByText("Loaded 2 records", { exact: false })).toBeVisible();
  await expect(page.getByText(/CSV record 3 · notes/).first()).toBeVisible();
});

test("larger CSV uploads complete while the browser event loop remains responsive", async ({ page }) => {
  await page.goto("/");
  const csv = ["customer,amount", ...Array.from({ length: 40000 }, (_, index) => `Customer ${index},${index + 1}`)].join("\n");
  await page.locator('input[type="file"]').setInputFiles({
    name: "large-40000-records.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByRole("button", { name: "Analyzing…" })).toBeVisible();
  await page.evaluate(() => {
    (window as Window & { __eventLoopResponsive?: boolean }).__eventLoopResponsive = false;
    window.setTimeout(() => {
      (window as Window & { __eventLoopResponsive?: boolean }).__eventLoopResponsive = true;
    }, 0);
  });
  await expect.poll(() => page.evaluate(() => (window as Window & { __eventLoopResponsive?: boolean }).__eventLoopResponsive)).toBe(true);
  await expect(page.getByText("Loaded 40,000 records", { exact: false })).toBeVisible({ timeout: 30000 });
});



test("UTF-8 BOM upload and safe-source export preserve values and spreadsheet semantics", async ({ page }) => {
  await page.goto("/");
  const source = '\uFEFFcustomer,account,amount,notes,formula\\r\\n"ACME, North",00042,-12.50,"line 1\\nline 2",=1+1\\r\\n';
  await page.locator('input[type="file"]').setInputFiles({
    name: "source-integrity.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(source, "utf8"),
  });

  await expect(page.getByText("Loaded 1 records", { exact: false })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export safe source" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("fixflow-source-source-integrity.csv");

  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  const exportedText = await readFile(downloadPath!, "utf8");
  expect(exportedText.charCodeAt(0)).toBe(0xFEFF);
  const parsed = Papa.parse<Record<string, string>>(exportedText.replace(/^\\uFEFF/, ""), {
    header: true,
    skipEmptyLines: true,
  });
  expect(parsed.errors).toHaveLength(0);
  expect(parsed.data).toEqual([{
    customer: "ACME, North",
    account: "00042",
    amount: "-12.50",
    notes: "line 1\\nline 2",
    formula: "'=1+1",
  }]);
});
