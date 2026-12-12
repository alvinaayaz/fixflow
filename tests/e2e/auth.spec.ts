import { expect, test } from "@playwright/test";

test("account entry page explains local-first behavior and exposes email auth", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Your data workspace" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await expect(page.getByText(/existing investigations remain in this browser/i)).toBeVisible();
});

test("account routes fail closed when Supabase is not configured", async ({ page }) => {
  await page.goto("/account");

  await expect(page).toHaveURL(/\/login\?error=configuration/);
  await expect(page.locator('p[role="alert"]')).toContainText("Account access is not configured yet");
});
