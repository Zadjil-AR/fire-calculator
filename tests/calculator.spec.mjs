import { expect, test } from "@playwright/test";
import { coastFire, incomeTax, whatIf, withdrawalNeeded } from "../docs/js/calculator.js";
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

test("full FIRE funds the years before pension and can occur after retirement", () => {
  const scenario = { ...base, currentAge: 59, expectedReturn: 0, currentSavings: 400000,
    statePension: 10000, pensionAge: 65 };
  const result = coastFire(scenario);
  expect(result.fireNumber).toBe(425000);
  expect(result.monthlyRequired).toBeCloseTo(25000 / 12);
  expect(result.fireAge).toBe(62.5);
  expect(coastFire({ ...scenario, monthlyContribution: 2100 }).fireAge).toBe(60);
  const fallsShort = coastFire({ ...scenario, monthlyContribution: 1000 });
  expect(fallsShort.coastAge).toBeNull();
  expect(fallsShort.potWithContributions).toBe(412000);
  expect(fallsShort.fireAge).toBe(60 + 8 / 12);
  expect(coastFire({ ...scenario, pensionAge: 59 }).fireAge).toBe(59);
  expect(coastFire({ ...scenario, statePension: 30000, pensionAge: 60 }).fireNumber).toBe(0);
  expect(coastFire({ ...scenario, statePension: 0 }).fireAge).toBeNull();
});

test("other income reduces the target and is bridged until it starts", () => {
  const scenario = { ...base, currentAge: 59, expectedReturn: 0, statePension: 10000, pensionAge: 65 };
  const later = coastFire({ ...scenario, otherIncome: 5000, otherIncomeAge: 62 });
  expect(later.ongoingTarget).toBe(250000);
  expect(later.fireNumber).toBe(250000 + 15000 * 2 + 10000 * 3);
  expect(coastFire({ ...scenario, otherIncome: 5000, otherIncomeAge: 55 }).fireNumber).toBe(300000);
  expect(coastFire({ ...scenario, otherIncome: 30000, otherIncomeAge: 60 }).fireNumber).toBe(0);
});

test("later income cannot increase the target", () => {
  const scenario = { ...base, currentAge: 59, expectedReturn: 0, statePension: 10000, pensionAge: 65 };
  const withoutOtherIncome = coastFire(scenario).fireNumber;
  expect(withoutOtherIncome).toBe(425000);
  for (const otherIncomeAge of [60, 62, 65, 80, 90, 100]) {
    expect(coastFire({ ...scenario, otherIncome: 5000, otherIncomeAge }).fireNumber)
      .toBeLessThanOrEqual(withoutOtherIncome);
  }
  expect(coastFire({ ...scenario, otherIncome: 5000, otherIncomeAge: 90 }).fireNumber).toBe(425000);
  expect(coastFire({ ...scenario, pensionAge: 90, otherIncome: 5000, otherIncomeAge: 65 }).fireNumber).toBe(525000);
});

test("UK income tax grosses up withdrawals by account type", () => {
  expect([12570, 50270, 100000, 125140, 130000, 150000, 200000].map(incomeTax)).toEqual([0, 7540, 27432, 42516, 44703, 53703, 76203]);
  expect(withdrawalNeeded(25000, 0)).toBe(25000);
  expect(withdrawalNeeded(10000, 12548, { tax: "uk", taxableShare: 0.75 })).toBe(0);
  const gross = withdrawalNeeded(25000, 20000, { tax: "uk", taxableShare: 0.75 });
  expect(20000 + gross - incomeTax(20000 + 0.75 * gross)).toBeCloseTo(25000, 2);

  const split = { ...base, investmentMode: "split", tax: "uk", pensionSavings: 0, isaSavings: 10000 };
  expect(coastFire(split).fireNumber).toBe(625000);
  const pensionOnly = coastFire({ ...split, pensionSavings: 10000, isaSavings: 0 });
  expect(pensionOnly.pensionFraction).toBe(1);
  expect(pensionOnly.ongoingWithdrawal).toBeCloseTo((25000 - 2514) / 0.85, 2);
  expect(pensionOnly.ongoingTax).toBeCloseTo(pensionOnly.ongoingWithdrawal - 25000, 2);
  expect(coastFire({ ...base, tax: "uk", pensionShare: 100 }).fireNumber).toBeCloseTo(pensionOnly.fireNumber, 2);
});

test("whatIf finds affordable spending, withdrawal rate, retirement ages and pot life", () => {
  const scenario = { ...base, currentAge: 59, expectedReturn: 0, currentSavings: 400000,
    statePension: 10000, pensionAge: 65 };
  const w = whatIf(scenario);
  expect(w.pot).toBe(400000);
  // Target is (spending − 10,000) ÷ 4% plus 10,000 a year until 65.
  expect(w.spending.map((row) => row.age)).toEqual([59, 60, 61]);
  expect(w.spending[0].spending).toBeCloseTo(23600, 1);
  expect(w.spending[1].spending).toBeCloseTo(24000, 1);
  expect(w.spending[2].spending).toBeCloseTo(24400, 1);
  expect(w.withdrawalRate.needed).toBeCloseTo(15000 / 350000 * 100, 6);
  expect(w.earliestAge).toBe(coastFire(scenario).fireAge);
  expect(w.lastsUntil).toBeCloseTo(83 + 1 / 3, 6);
  expect(w.spendLessAge).toBeLessThan(w.earliestAge);
  expect(w.spendMoreAge).toBeNull();
  expect(w.returns.map((row) => row.expectedReturn)).toEqual([-2, 0, 2]);
  expect(w.returns[2].spending).toBeGreaterThan(w.returns[1].spending);
  expect(whatIf({ ...scenario, monthlyContribution: 1000 }).pot).toBe(412000);

  const covered = whatIf({ ...scenario, statePension: 30000, pensionAge: 60 });
  expect(covered.withdrawalRate.needed).toBe(0);
  expect(covered.lastsUntil).toBeNull();
  expect(whatIf({ ...scenario, currentSavings: 10000 }).withdrawalRate.needed).toBeNull();
});

test("whatIf checks depletion at the age-100 horizon", () => {
  const scenario = { ...base, currentAge: 59, expectedReturn: 0, currentSavings: 1000000 };
  expect(whatIf(scenario).lastsUntil).toBe(100);
  expect(whatIf({ ...scenario, currentSavings: 1000001 }).lastsUntil).toBeNull();
  expect(whatIf({ ...scenario, statePension: 25000, pensionAge: 100 }).lastsUntil).toBeNull();
});

test("the payment that reaches Coast FIRE is the last one projected", () => {
  const scenario = { ...base, currentAge: 59, retirementAge: 60, currentSavings: 0,
    annualSpending: 400, expectedReturn: 10, monthlyContribution: 4000 };
  const result = coastFire(scenario);
  expect(result.coastAge).toBe(59 + 3 / 12);
  expect(result.fireAge).toBe(result.coastAge);
  expect(result.series.map((point) => point.age)).toEqual([59, 59.25, 60]);
  expect(result.series[1].balance).toBeGreaterThan(12000);
  expect(result.potWithContributions).toBeCloseTo(4000 * (1.1 ** (11 / 12) + 1.1 ** (10 / 12) + 1.1 ** (9 / 12)));

  const alreadyAtCoast = coastFire({ ...scenario, currentSavings: 9500 });
  expect(alreadyAtCoast.coastAge).toBe(59);
  expect(alreadyAtCoast.series.map((point) => point.age)).toEqual([59, 60]);
  expect(alreadyAtCoast.fireAge).toBe(59 + 7 / 12);
  expect(alreadyAtCoast.potWithContributions).toBe(alreadyAtCoast.potWithoutContributions);
});

test("chart includes a mid-year stop without adding a year-by-year row", async ({ page }) => {
  await page.goto("./?currentAge=59&retirementAge=60&currentSavings=0&annualSpending=400&expectedReturn=10&inflation=0&statePension=0&monthlyContribution=4000");
  await expect(page.locator("#chart .line-pot")).toHaveAttribute("d", /L.*L/);
  await expect(page.locator("#year-table tr")).toHaveCount(2);
  expect(await page.locator("#year-table tr td:first-child").allTextContents()).toEqual(["59", "60"]);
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

  await expect(page.getByLabel("Current age")).toHaveValue("50");
  await expect(page.getByLabel("Invested today")).toHaveValue("500,000");
  await expect(page.getByLabel("Yearly spending in retirement")).toHaveValue("35,000");
  await expect(page.locator("#coast-number")).toHaveText("£451,549");
  await expect(page.locator("#stat-fire")).toHaveText("£693,911");
  await expect(page.locator("#required-saving")).toBeHidden();
  await page.getByLabel("Invested today").fill("350000");
  await expect(page.locator("#required-saving")).toContainText("£1,043 a month");
  await expect(page.locator("#status-title")).toHaveText("Not at Coast FIRE yet");
  await expect(page.locator("#chart svg")).toBeVisible();

  await page.getByLabel("Monthly saving (optional)").fill("1200");
  await expect(page.locator("#status-title")).toHaveText("On track to coast at age 58");
  await expect(page.locator(".marker-label")).toHaveText("Coast at 58");
  await expect(page.locator("#stat-fire-age")).toHaveText("60");
  await expect(page.locator("#stat-contrib")).toHaveText("£695,150");
  await expect(page.locator("#stat-contrib-note")).toHaveText("£1,200 a month for 8 years 6 months, then growth only");
  await expect(page).toHaveURL(/\?currentSavings=350000&monthlyContribution=1200$/);

  await page.getByLabel("Invested today").fill("500000");
  await expect(page.locator("#status-title")).toHaveText("You've reached Coast FIRE");
  await expect(page.locator("#stat-fire-age")).toHaveText("58 years 4 mo");
  await expect(page.locator("#stat-contrib")).toHaveText("£768,368");
});

test("split balances replace the total and restore from a shared link", async ({ page }) => {
  await page.goto("./?tax=none");
  await page.getByLabel("Enter investments as").selectOption("split");
  await expect(page.getByLabel("Private or workplace pension")).toHaveValue("300,000");
  await expect(page.getByLabel("ISA", { exact: true })).toHaveValue("100,000");
  await expect(page.getByLabel("General savings")).toHaveValue("100,000");
  await expect(page.locator("#progress-saved")).toHaveText("£500,000 invested");
  await page.getByLabel("ISA", { exact: true }).fill("150,000");
  await page.getByLabel("General savings").fill("50000.25");
  await page.getByLabel("State Pension age").fill("60");
  await page.getByLabel("Annual State Pension").fill("10000");
  await page.reload();
  await expect(page.getByLabel("Invested today")).toBeHidden();
  await expect(page.getByLabel("General savings")).toHaveValue("50,000.25");
  await expect(page.locator("#progress-saved")).toHaveText("£500,000 invested");
  await expect(page.locator("#stat-fire")).toHaveText("£625,000");
});

test("assumptions are adjustable and legacy currency links use GBP", async ({ page }) => {
  await page.goto("./?inflation=0&currency=USD&annualSpending=40000&statePension=0&tax=none");
  await expect(page.getByLabel("Inflation")).toBeHidden();
  await page.getByText("Assumptions").click();
  await expect(page.getByLabel("Inflation")).toHaveValue("0");
  await expect(page.getByLabel("Currency")).toHaveCount(0);
  await expect(page.getByLabel("Annual State Pension")).toHaveValue("0");
  await expect(page.locator("#stat-fire")).toHaveText("£1,000,000");
  await expect(page).not.toHaveURL(/currency=/);

  await page.getByLabel("Safe withdrawal rate").fill("3.5");
  await expect(page.locator("#stat-fire")).toHaveText("£1,142,857");
  await page.reload();
  await expect(page.getByLabel("Annual State Pension")).toHaveValue("0");
  await expect(page.locator("#stat-fire")).toHaveText("£1,142,857");
});

test("other income and the tax setting update results and the shared link", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByLabel("Other yearly income (optional)")).toBeHidden();
  await page.getByText("Other income", { exact: true }).click();
  await page.getByLabel("Other yearly income (optional)").fill("10000");
  await expect(page.locator("#workings")).toContainText("other income (age 60)");
  await expect(page).toHaveURL(/\?otherIncome=10000$/);
  const withTax = await page.locator("#stat-fire").textContent();
  await page.getByText("Assumptions").click();
  await page.getByLabel("Tax on retirement income").selectOption("none");
  await expect(page.locator("#stat-fire")).not.toHaveText(withTax);
  await expect(page.locator("#workings")).toContainText("Tax: ignored.");
  await expect(page).toHaveURL(/\?otherIncome=10000&tax=none$/);
  await page.getByLabel("Enter investments as").selectOption("split");
  await expect(page.getByLabel("Share held in pensions")).toBeHidden();
});

test("workings describe additional funding when an intermediate income stage sets the target", async ({ page }) => {
  await page.goto("./?retirementAge=60&annualSpending=25000&statePension=10000&pensionAge=65&otherIncome=5000&otherIncomeAge=90&withdrawalRate=4&tax=none");
  await expect(page.locator('[data-group="other-income"]')).toHaveAttribute("open", "");
  await expect(page.locator("#stat-fire")).toHaveText("£425,000");
  await expect(page.locator("#workings")).toContainText("£250,000 ongoing pot + £175,000 additional funding = £425,000");
  await expect(page.locator("#workings")).toContainText("funding the withdrawal indefinitely at each income-start stage");
  await expect(page.locator("#workings")).not.toContainText("This reserve");
});

test("spending can be entered monthly and converts when switching", async ({ page }) => {
  await page.goto("./?tax=none&statePension=0");
  const fire = await page.locator("#stat-fire").textContent();
  await page.getByLabel("Enter spending as").selectOption("monthly");
  await expect(page.getByLabel("Yearly spending in retirement")).toBeHidden();
  const monthly = page.getByLabel("Monthly spending in retirement");
  await expect(monthly).toHaveValue("2,916.67");
  await monthly.fill("3,000");
  await expect(page.locator("#stat-fire")).toHaveText("£900,000");
  await expect(page).toHaveURL(/spendingPeriod=monthly&monthlySpending=3000/);
  await expect(page.locator('[data-what-if="spending"] dd').first()).toContainText("/month");
  await page.reload();
  await expect(monthly).toHaveValue("3,000");
  await page.getByLabel("Enter spending as").selectOption("annual");
  await expect(page.getByLabel("Yearly spending in retirement")).toHaveValue("36,000");
  await page.getByLabel("Yearly spending in retirement").fill("35000");
  await expect(page.locator("#stat-fire")).toHaveText(fire);
});

test("spending conversion accepts leading decimals and clears stale paste errors", async ({ page }) => {
  await page.goto("./?tax=none&statePension=0");
  const period = page.getByLabel("Enter spending as");
  const monthly = page.getByLabel("Monthly spending in retirement");
  const annual = page.getByLabel("Yearly spending in retirement");
  await period.selectOption("monthly");
  await monthly.fill(".5");
  await period.selectOption("annual");
  await expect(annual).toHaveValue("6");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");

  await period.selectOption("monthly");
  await monthly.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", "1,5");
    input.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, clipboardData }));
    input.value = "1,5";
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
  });
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  const url = page.url();
  await period.selectOption("annual");
  await expect(period).toHaveValue("monthly");
  await expect(monthly).toHaveAccessibleDescription(/Enter a number/);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  expect(page.url()).toBe(url);
  await monthly.fill("100");
  await period.selectOption("annual");
  await annual.fill("1200");
  await period.selectOption("monthly");
  await expect(monthly).toHaveValue("100");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
});

test("invalid spending grouping cannot be converted", async ({ page }) => {
  await page.goto("./?tax=none&statePension=0");
  const period = page.getByLabel("Enter spending as");
  const annual = page.getByLabel("Yearly spending in retirement");
  const url = page.url();
  await annual.evaluate((input) => { input.value = "1,5"; });
  await period.selectOption("monthly");
  await expect(period).toHaveValue("annual");
  await expect(annual).toHaveAccessibleDescription(/Enter a number/);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  expect(page.url()).toBe(url);
  await annual.fill("1500");
  await period.selectOption("monthly");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
});

test("switching spending periods preserves precision and shared results", async ({ page }) => {
  for (const [annualValue, monthlyValue, target] of [
    ["35000", "2,916.67", "£875,000"],
    ["0.5", "0.04", "£13"],
    ["0.21", "0.02", "£5"],
  ]) {
    await page.goto(`./?tax=none&statePension=0&annualSpending=${annualValue}`);
    const period = page.getByLabel("Enter spending as");
    const annual = page.getByLabel("Yearly spending in retirement");
    const monthly = page.getByLabel("Monthly spending in retirement");
    await expect(page.locator("#stat-fire")).toHaveText(target);
    await period.selectOption("monthly");
    await expect(monthly).toHaveValue(monthlyValue);
    await expect(page.locator("#stat-fire")).toHaveText(target);
    const shared = page.url();
    await page.reload();
    await expect(monthly).toHaveValue(monthlyValue);
    await expect(page.locator("#stat-fire")).toHaveText(target);
    expect(page.url()).toBe(shared);
    for (let i = 0; i < 3; i++) {
      await period.selectOption("annual");
      await expect(annual).toHaveValue(annualValue === "35000" ? "35,000" : annualValue);
      expect(new URL(page.url()).searchParams.get("annualSpending") ?? "35000").toBe(annualValue);
      await expect(page.locator("#stat-fire")).toHaveText(target);
      await period.selectOption("monthly");
    }
  }
});

test("monthly spending respects the yearly spending cap", async ({ page }) => {
  await page.goto("./?tax=none&statePension=0");
  await page.getByLabel("Enter spending as").selectOption("monthly");
  const monthly = page.getByLabel("Monthly spending in retirement");
  await monthly.fill("83333.33333333333");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
  await page.getByLabel("Enter spending as").selectOption("annual");
  await expect(page.getByLabel("Yearly spending in retirement")).toHaveValue("1,000,000");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
  await page.getByLabel("Enter spending as").selectOption("monthly");
  await monthly.fill("83333.34");
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
});

test("what if section shows alternative outcomes", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "What if…" })).toBeVisible();
  await expect(page.locator(".what-if-family h4")).toHaveText([
    "What you could spend", "When you could retire", "Drawing from your pot at 60", "If investment returns differ",
  ]);
  const spending = page.locator('[data-family="spending"] [data-what-if]');
  expect(await spending.evaluateAll((cards) => cards.map((card) => card.dataset.whatIf))).toEqual(["earlier", "spending", "later"]);
  await expect(page.locator('[data-what-if="spending"]')).toHaveClass("is-current");
  await expect(page.locator('[data-what-if="earlier"]')).toContainText("at 59");
  await expect(page.locator('[data-what-if="later"]')).toContainText("at 61");
  await expect(page.locator('[data-what-if="rate"] dd').first()).toHaveText("3.57%");
  await expect(page.locator('[data-what-if="earliest"] dd').first()).toHaveText("58 years 4 mo");
  await expect(page.locator("#returns-table tr")).toHaveCount(3);
  await expect(page.locator("#returns-table tr").nth(1)).toContainText("£451,549");
  await expect(page.locator("#returns-table tr").first()).toContainText("5% (−2%)");
});

test("forward delete can pass a money grouping separator", async ({ page }) => {
  await page.goto("./?currentSavings=1000");
  const savings = page.getByLabel("Invested today");
  await savings.focus();
  await savings.evaluate((input) => input.setSelectionRange(1, 1));
  await page.keyboard.press("Delete");
  await page.keyboard.press("Delete");
  await expect(savings).toHaveValue("100");
  await expect(page).toHaveURL(/\?currentSavings=100$/);
});

test("shared scientific-notation money values load as decimal amounts", async ({ page }) => {
  await page.goto("./?currentSavings=1e5&annualSpending=3.5e4&monthlyContribution=1e-7");
  await expect(page.getByLabel("Invested today")).toHaveValue("100,000");
  await expect(page.getByLabel("Yearly spending in retirement")).toHaveValue("35,000");
  await expect(page.getByLabel("Monthly saving (optional)")).toHaveValue("0.0000001");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
  await page.reload();
  await expect(page.getByLabel("Invested today")).toHaveValue("100,000");
  await expect(page.getByLabel("Monthly saving (optional)")).toHaveValue("0.0000001");
});

test("invalid inputs do not overwrite the last valid shared URL", async ({ page }) => {
  await page.goto("./?currentSavings=1000#results");
  const savings = page.getByLabel("Invested today");
  await savings.focus();
  await savings.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", "1,5");
    input.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, clipboardData }));
    input.value = "1,5";
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
  });
  await savings.blur();
  await expect(savings).toHaveAccessibleDescription(/Enter a number/);
  await expect(page).toHaveURL(/\?currentSavings=1000#results$/);
  await page.getByLabel("Current age").fill("51");
  await expect(page).toHaveURL(/\?currentSavings=1000#results$/);
  await savings.fill("1500");
  await expect(page).toHaveURL(/\?currentAge=51&currentSavings=1500#results$/);
});

test("pasting into grouped amounts validates the clipboard text before regrouping", async ({ page, context }) => {
  await page.goto("./?currentSavings=1000");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const savings = page.getByLabel("Invested today");
  const paste = async (text, start, end = start) => {
    await page.evaluate((value) => navigator.clipboard.writeText(value), text);
    await savings.focus();
    await savings.evaluate((input, range) => input.setSelectionRange(...range), [start, end]);
    await page.keyboard.press("Control+V");
  };

  await paste("2", 2);
  await expect(savings).toHaveValue("12,000");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");
  await expect(page).toHaveURL(/\?currentSavings=12000$/);

  await savings.fill("1500");
  await paste("1,5", 0, 3);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
  await expect(page).toHaveURL(/\?currentSavings=1500$/);
  await savings.fill("1500");
  await expect(page.locator("#results")).not.toHaveAttribute("data-stale");

  await paste("12,345", 0, 5);
  await expect(savings).toHaveValue("12,345");
  await expect(page).toHaveURL(/\?currentSavings=12345$/);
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

test("other income start age is limited to 90", async ({ page }) => {
  await page.goto("./");
  await page.getByText("Other income", { exact: true }).click();
  const age = page.getByLabel("Other income starts at age");
  await expect(age).toHaveAttribute("max", "90");
  await age.fill("90");
  await age.blur();
  await expect(age).not.toHaveAttribute("aria-invalid");
  await age.fill("91");
  await age.blur();
  await expect(age).toHaveAccessibleDescription(/90 or less/);
  await expect(page.locator("#results")).toHaveAttribute("data-stale", "");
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
  await expect(page.locator("#stat-fire-age")).toHaveText("58 years 4 mo");
});

test("incomplete optional numeric input is invalid rather than zero", async ({ page }) => {
  await page.goto("./");
  const saving = page.getByLabel("Monthly saving (optional)");
  await saving.fill("");
  await page.keyboard.type("1e");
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
    await expect(bar).toContainText("£451,549");

    await page.locator("#results").scrollIntoViewIfNeeded();
    await expect(bar).toBeHidden();
  });
});
