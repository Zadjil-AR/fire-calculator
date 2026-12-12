import { expect, test } from "@playwright/test";
import { coastFire } from "../docs/js/calculator.js";
import { renderChart } from "../docs/js/chart.js";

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

test("coastFire validates whole ages and retirement bounds", () => {
  for (const ages of [
    { currentAge: 30.5 },
    { retirementAge: 60.5 },
    { currentAge: 40, retirementAge: 40 },
    { retirementAge: 39 },
    { retirementAge: 71 },
  ]) {
    expect(() => coastFire({ ...base, ...ages })).toThrow(RangeError);
  }
  for (const retirementAge of [40, 70]) {
    const result = coastFire({ ...base, currentAge: retirementAge - 1, retirementAge });
    expect(result.series.at(-1).age).toBe(retirementAge);
    expect(result.series).toHaveLength(2);
  }
});

test("a zero target is already reached with finite progress", () => {
  for (const currentSavings of [0, 1000]) {
    const result = coastFire({ ...base, currentSavings, annualSpending: 0 });
    expect(result.progress).toBe(1);
    expect(result.reachedCoast).toBe(true);
    expect(result.coastAge).toBe(base.currentAge);
  }
});

test("chart falls back when axis bounds overflow", () => {
  const container = { textContent: "", innerHTML: "" };
  const value = 1.75e308;
  renderChart(
    container,
    {
      series: [
        { age: 30, balance: value, coastRequired: value },
        { age: 31, balance: value, coastRequired: value },
      ],
      coastAge: null,
    },
    { formatCompact: String, label: "Projection chart" }
  );
  expect(container.textContent).toBe("Chart unavailable for these values.");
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
  await retirement.fill("30");
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  await expect(retirement).not.toHaveAttribute("aria-invalid");

  await retirement.blur();
  await expect(retirement).toHaveAttribute("aria-invalid", "true");
  await expect(retirement).toHaveAccessibleDescription(/Enter 40 or more/);

  await retirement.fill("65");
  await expect(retirement).not.toHaveAttribute("aria-invalid");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
});

test("age validation exposes dependent errors on commit and rejects decimals", async ({ page }) => {
  await page.goto("./");
  const current = page.getByLabel("Current age");
  const retirement = page.getByLabel("Target retirement age");

  await current.fill("65");
  await expect(retirement).not.toHaveAttribute("aria-invalid");
  await current.blur();
  await expect(retirement).toHaveAccessibleDescription(/at least one year after/);
  await expect(retirement).toHaveAttribute("aria-invalid", "true");

  await retirement.fill("66");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
  await current.fill("30.5");
  await current.blur();
  await expect(current).toHaveAccessibleDescription(/whole number/);
  await retirement.fill("60.5");
  await retirement.blur();
  await expect(retirement).toHaveAccessibleDescription(/whole number/);

  await current.fill("30");
  for (const [value, message] of [["39", /40 or more/], ["71", /70 or less/]]) {
    await retirement.fill(value);
    await retirement.blur();
    await expect(retirement).toHaveAccessibleDescription(message);
  }
});

test("dependent age errors are exposed on both change and focusout", async ({ page }) => {
  for (const event of ["change", "focusout"]) {
    await page.goto("./");
    const current = page.getByLabel("Current age");
    const retirement = page.getByLabel("Target retirement age");
    await current.fill("60");
    await current.dispatchEvent(event);
    await expect(retirement).toHaveAccessibleDescription(/at least one year after/);
    await expect(retirement).toHaveAttribute("aria-invalid", "true");
  }
});

test("shared fractional ages are invalid and a one-year horizon renders", async ({ page }) => {
  await page.goto("./?currentAge=30.5&retirementAge=60");
  await expect(page.getByLabel("Current age")).toHaveAccessibleDescription(/whole number/);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");

  await page.goto("./?currentAge=39&retirementAge=40");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
  await expect(page.locator("#year-table tr")).toHaveCount(2);
  await expect(page.locator("#chart svg")).toBeVisible();
  expect(await page.locator("#chart .tick[y='212']").allTextContents()).toEqual(["39", "40"]);
});

test("savings are capped and URL-loaded assumption errors are expanded", async ({ page }) => {
  await page.goto("./?currentSavings=1000000000");
  await expect(page.locator("#chart svg")).toBeVisible();
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");

  for (const field of ["currentSavings", "monthlyContribution"]) {
    await page.goto(`./?${field}=1000000001`);
    await expect(page.locator(`#field-${field}`)).toHaveAccessibleDescription(/1000000000 or less/);
    await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  }

  await page.goto("./?withdrawalRate=0");
  await expect(page.locator('[data-group="assumptions"]')).toHaveAttribute("open", "");
  await expect(page.getByLabel("Safe withdrawal rate")).toHaveAccessibleDescription(/0.5 or more/);
});

test("yearly spending is capped at one million, including shared URLs", async ({ page }) => {
  await page.goto("./?annualSpending=1000001");
  await expect(page.getByLabel("Yearly spending in retirement")).toHaveAccessibleDescription(/1000000 or less/);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");

  await page.goto("./");
  const spending = page.getByLabel("Yearly spending in retirement");
  await spending.fill("1000001");
  await spending.blur();
  await expect(spending).toHaveAccessibleDescription(/1000000 or less/);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
});

test("browser Back restores scenario inputs, results, and the URL fragment", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("./?monthlyContribution=900");

  await page.locator("#summary-bar").click();
  await expect(page).toHaveURL(/#results$/);
  await page.getByLabel("Monthly saving (optional)").fill("400");
  await expect(page).toHaveURL(/\?monthlyContribution=400#results$/);

  await page.goBack();
  await expect(page).toHaveURL(/\?monthlyContribution=900$/);
  await expect(page.getByLabel("Monthly saving (optional)")).toHaveValue("900");
  await expect(page.locator("#status-title")).toHaveText("On track to coast at age 49");
});

test("incomplete optional numeric input is invalid rather than zero", async ({ page }) => {
  await page.goto("./");
  const saving = page.getByLabel("Monthly saving (optional)");
  await saving.fill("");
  await page.keyboard.type("1e");
  expect(await saving.evaluate((el) => el.validity.badInput)).toBe(true);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  await saving.blur();
  await expect(saving).toHaveAccessibleDescription(/Enter a number/);
  await saving.fill("");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
});

test("zero spending displays finite progress", async ({ page }) => {
  for (const currentSavings of [0, 1000]) {
    await page.goto(`./?currentSavings=${currentSavings}&annualSpending=0`);
    await expect(page.locator("#status-title")).toHaveText("You've reached Coast FIRE");
    await expect(page.locator("#progress-percent")).toHaveText("100%");
    await expect(page.locator("#progress-bar")).toHaveAttribute("aria-valuenow", "100");
    await expect(page.locator("#summary-progress")).toHaveText("100% there");
    await expect(page.locator("#workings")).not.toContainText("÷ £0 =");
  }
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
