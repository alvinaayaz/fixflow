import { expect, test } from "@playwright/test";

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
  await expect(page.getByText(/fewer fields than the header row/i)).toBeVisible();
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
    buffer: Buffer.from("customer,amount\\nAcme\\n"),
  });
  await expect(page.getByText(/CSV parsing stopped/i)).toBeVisible();
  await expect(page.getByText("0", { exact: true }).first()).toBeVisible();
});
