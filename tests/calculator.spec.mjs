import { expect, test } from "@playwright/test";
import { coastFire } from "../docs/js/calculator.js";

const base = {
  currentAge: 30,
  retirementAge: 60,
  currentSavings: 30000,
  monthlyContribution: 0,
  annualSpending: 25000,
  expectedReturn: 7,
  inflation: 0,
  withdrawalRate: 4,
};

test("coastFire discounts the FIRE number by real growth and finds the Coast age", () => {
  const plain = coastFire(base);
  expect(plain.fireNumber).toBe(625000);
  expect(Math.round(plain.coastNumber)).toBe(82104);
  expect(plain.coastAge).toBeNull();
  expect(plain.series).toHaveLength(31);

  const inflated = coastFire({ ...base, inflation: 2.5 });
  expect(inflated.realRate).toBeCloseTo(1.07 / 1.025 - 1, 10);
  expect(Math.round(inflated.coastNumber)).toBe(172220);

  const saving = coastFire({ ...base, monthlyContribution: 900, inflation: 2.5 });
  expect(Math.floor(saving.coastAge)).toBe(49);

  const reached = coastFire({ ...base, currentSavings: 100000 });
  expect(reached.reachedCoast).toBe(true);
  expect(reached.coastAge).toBe(30);

  expect(() => coastFire({ ...base, retirementAge: 30 })).toThrow(RangeError);
});

test("the site loads with live Coast FIRE results", async ({ page }) => {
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

  await expect(page.locator("#coast-number")).toHaveText("£172,220");
  await expect(page.locator("#status-title")).toHaveText("Not at Coast FIRE yet");
  await expect(page.locator("#stat-fire")).toHaveText("£625,000");
  await expect(page.locator("#chart svg")).toBeVisible();

  await page.getByLabel("Monthly saving (optional)").fill("900");
  await expect(page.locator("#status-title")).toHaveText("On track to coast at age 49");
  await expect(page.locator(".marker-label")).toHaveText("Coast at 49");
  await expect(page).toHaveURL(/\?monthlyContribution=900$/);

  await page.getByLabel("Invested today").fill("200000");
  await expect(page.locator("#status-title")).toHaveText("You've reached Coast FIRE");
});

test("assumptions are tucked away but adjustable, and links restore inputs", async ({ page }) => {
  await page.goto("./?inflation=0&currency=USD&annualSpending=40000");
  await expect(page.getByLabel("Inflation")).toBeHidden();
  await page.getByText("Assumptions").click();
  await expect(page.getByLabel("Inflation")).toHaveValue("0");
  await expect(page.getByLabel("Currency")).toHaveValue("USD");
  await expect(page.locator("#stat-fire")).toHaveText("$1,000,000");

  await page.getByLabel("Safe withdrawal rate").fill("3.5");
  await expect(page.locator("#stat-fire")).toHaveText("$1,142,857");
});

test("invalid input shows an error after leaving the field", async ({ page }) => {
  await page.goto("./");
  const retirement = page.getByLabel("Target retirement age");
  await retirement.fill("25");
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  await expect(retirement).not.toHaveAttribute("aria-invalid");

  await retirement.blur();
  await expect(retirement).toHaveAttribute("aria-invalid", "true");
  await expect(retirement).toHaveAccessibleDescription(/Must be after your current age/);

  await retirement.fill("65");
  await expect(retirement).not.toHaveAttribute("aria-invalid");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test("fits the screen and keeps the result in view while editing", async ({ page }) => {
    await page.goto("./");
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(375);

    const bar = page.locator("#summary-bar");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("£172,220");

    await page.locator("#results").scrollIntoViewIfNeeded();
    await expect(bar).toBeHidden();
  });
});
