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
  await expect(page.getByText(/import identifier columns as Text to preserve leading zeros/i)).toBeVisible();

  const findingsDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export findings" }).click();
  const findingsDownload = await findingsDownloadPromise;
  expect(findingsDownload.suggestedFilename()).toBe("fixflow-findings.csv");

  const sourceDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export safe source" }).click();
  const sourceDownload = await sourceDownloadPromise;
  expect(sourceDownload.suggestedFilename()).toBe("fixflow-source-browser-check.csv");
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
test("Excel workbook export downloads a workbook with a stable filename", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore sample data" }).click();
  await expect(page.getByText("Loaded 6 records", { exact: false })).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Excel workbook" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("fixflow-sample-transactions.xlsx");
});
test("current investigation and review status persist and can be closed then reopened", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore sample data" }).click();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Mark reviewed" }).first().click();
  await expect(page.getByText("1 reviewed", { exact: true })).toBeVisible();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("sample-transactions.csv", { exact: true }).last().last()).toBeVisible();
  await expect(page.getByText("1 reviewed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reviewed", exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Close investigation" }).click();
  await expect(page.getByText("Your investigation starts here")).toBeVisible();
  await expect(page.getByText("sample-transactions", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Open investigation" }).click();
  await expect(page.getByText("sample-transactions.csv", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("1 reviewed", { exact: true })).toBeVisible();
});

test("multiple investigations keep separate data and review progress and can be deleted individually", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore sample data" }).click();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mark reviewed" }).first().click();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({
    name: "second-investigation.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["vendor,amount", "Northwind,40", ",50"].join("\n")),
  });
  await expect(page.getByText("Loaded 2 records", { exact: false })).toBeVisible();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  await expect(page.getByText("sample-transactions", { exact: true })).toBeVisible();
  await expect(page.getByText("second-investigation", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Open investigation" }).click();
  await expect(page.getByText("sample-transactions.csv", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("1 reviewed", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Open investigation" }).click();
  await expect(page.getByText("second-investigation.csv", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("0 reviewed", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Delete second-investigation" }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await expect(page.getByText("second-investigation", { exact: true })).toHaveCount(0);
  await expect(page.getByText("sample-transactions", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("sample-transactions.csv", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("1 reviewed", { exact: true })).toBeVisible();
  await expect(page.getByText("second-investigation", { exact: true })).toHaveCount(0);
});

test("existing single-workspace browser data migrates into the investigation library", async ({ page }) => {
  await page.route("**/_next/**", (route) => route.abort());
  await page.goto("/");
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("fixflow-local-workspace", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("workspace");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("workspace", "readwrite");
      transaction.objectStore("workspace").put({
        rows: [{ customer: "Legacy Co", amount: "75" }],
        columns: ["customer", "amount"],
        filename: "legacy-import.csv",
        findings: [],
        reviewed: [],
        savedAt: "2026-12-01T00:00:00.000Z",
      }, "current");
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }));
  await page.unroute("**/_next/**");
  await page.reload();
  await expect(page.getByText("legacy-import", { exact: true })).toBeVisible();
  await expect(page.getByText("legacy-import.csv", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("1", { exact: true }).first()).toBeVisible();
});


test("cloud save is explicit and fails closed when the provider is not configured", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore sample data" }).click();
  await expect(page.getByRole("button", { name: "Save separate cloud copy" })).toBeVisible();
  await page.getByRole("button", { name: "Save separate cloud copy" }).click();
  await expect(page.getByRole("status")).toContainText(/Cloud saving is not configured/i);
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
});
