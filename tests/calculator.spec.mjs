import { expect, test } from "@playwright/test";

test("the site loads and calculates a FIRE number from the form", async ({ page }) => {
  const response = await page.goto("./");
  expect(response.ok()).toBe(true);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content", "width=device-width, initial-scale=1"
  );
  await expect(page.getByRole("heading", { name: "FIRE Calculator" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View On GitHub" })).toHaveAttribute(
    "href", "https://github.com/Zadjil-AR/fire-calculator"
  );
  await expect(page.locator("body")).toHaveCSS("background-image", /linear-gradient/);

  const calculate = page.getByRole("button", { name: "Calculate" });
  const result = page.locator("#result");
  await calculate.click();
  await expect(result).toHaveText("FIRE number: $1,000,000");

  await page.getByLabel("Annual expenses").fill("30000");
  await page.getByLabel("Withdrawal rate (%)").fill("3.5");
  await calculate.click();
  await expect(result).toHaveText("FIRE number: $857,143");
});
