// Core calculation logic: keep pure so it is easy to test and extend.
// All money values are in today's money; growth uses the inflation-adjusted (real) return.

export function fireNumber(annualExpenses, withdrawalRatePercent) {
  if (!(withdrawalRatePercent > 0)) {
    throw new RangeError("Withdrawal rate must be greater than 0");
  }
  return annualExpenses / (withdrawalRatePercent / 100);
}

export function realReturn(nominalPercent, inflationPercent) {
  return (1 + nominalPercent / 100) / (1 + inflationPercent / 100) - 1;
}

export function coastFireNumber(target, realRate, years) {
  return target / (1 + realRate) ** years;
}

// UK income tax (England, Wales and Northern Ireland, 2026/27), with bands
// assumed to rise with inflation so they stay fixed in today's money.
const PERSONAL_ALLOWANCE = 12570;
const TAPER_START = 100000;
const BASIC_BAND = 37700;
// The allowance is fully tapered away by £125,140, so above this point taxable
// income equals total income and the 45% band starts at £125,140 of total income.
const ADDITIONAL_THRESHOLD = 125140;

export function incomeTax(income) {
  const allowance = Math.max(0, PERSONAL_ALLOWANCE - Math.max(0, income - TAPER_START) / 2);
  const taxable = Math.max(0, income - allowance);
  return 0.2 * Math.min(taxable, BASIC_BAND)
    + 0.4 * Math.max(0, Math.min(taxable, ADDITIONAL_THRESHOLD) - BASIC_BAND)
    + 0.45 * Math.max(0, taxable - ADDITIONAL_THRESHOLD);
}

// Taxable fraction of each pound withdrawn from a private pension (25% is tax-free).
export const PENSION_TAXABLE = 0.75;

// Gross yearly withdrawal from savings so that, after income tax on it and on
// `income`, you can spend `spending`. `taxableShare` is the taxable fraction of withdrawals.
export function withdrawalNeeded(spending, income, { tax = "none", taxableShare = 0 } = {}) {
  if (tax !== "uk") return Math.max(0, spending - income);
  const net = (gross) => income + gross - incomeTax(income + taxableShare * gross);
  const gap = spending - net(0);
  if (gap <= 0) return 0;
  // Each extra pound withdrawn loses at most 60% (the allowance taper) of its taxable part.
  let low = gap;
  let high = gap / (1 - 0.6 * taxableShare);
  for (let i = 0; i < 100 && high - low > 1e-9 * high; i++) {
    const mid = (low + high) / 2;
    if (net(mid) < spending) low = mid;
    else high = mid;
  }
  return high;
}

// Shared setup for a scenario: account mix, tax, income stages, and the pot
// needed to retire at any age. Does not validate ages.
function makePlan({
  investmentMode = "total",
  currentSavings,
  pensionSavings = 0,
  isaSavings = 0,
  generalSavings = 0,
  pensionShare = 0,
  pensionAge = 67,
  statePension = 0,
  otherIncome = 0,
  otherIncomeAge,
  annualSpending,
  expectedReturn,
  inflation = 0,
  withdrawalRate,
  tax = "none",
}) {
  const rate = realReturn(expectedReturn, inflation);
  const split = investmentMode === "split";
  const invested = split ? pensionSavings + isaSavings + generalSavings : currentSavings;
  // Withdrawals are assumed to come from each account in proportion to its balance.
  const pensionFraction = split ? (invested > 0 ? pensionSavings / invested : 0) : pensionShare / 100;
  const taxOptions = { tax, taxableShare: pensionFraction * PENSION_TAXABLE };
  const incomes = [
    { amount: statePension, age: pensionAge },
    { amount: otherIncome, age: otherIncomeAge },
  ].filter((income) => income.amount > 0);
  const starts = [...new Set(incomes.map((income) => income.age))].sort((a, b) => a - b);
  const incomeAt = (age) => incomes.reduce((sum, income) => sum + (income.age <= age ? income.amount : 0), 0);
  const needAt = (age) => withdrawalNeeded(annualSpending, incomeAt(age), taxOptions);
  // Consider funding the remaining withdrawal indefinitely at each income start,
  // plus the reserve for larger withdrawals before that stage.
  const targetAt = (age) => {
    let reserve = 0;
    let need = needAt(age);
    let target = fireNumber(need, withdrawalRate);
    for (const start of starts) {
      if (start <= age) continue;
      const nextNeed = needAt(start);
      reserve += (need - nextNeed) * (start - age);
      target = Math.min(target, fireNumber(nextNeed, withdrawalRate) + reserve);
      need = nextNeed;
    }
    return target;
  };
  // Future value of one unit saved at each month end.
  const logGrowth = Math.log1p(rate) / 12;
  const monthlyRate = Math.expm1(logGrowth);
  const savingsFactor = (months) => monthlyRate === 0 ? months : Math.expm1(logGrowth * months) / monthlyRate;
  return { rate, invested, pensionFraction, taxOptions, incomeAt, needAt, targetAt, savingsFactor };
}

export function coastFire(inputs) {
  const {
    currentAge,
    retirementAge,
    pensionAge = 67,
    otherIncomeAge = retirementAge,
    monthlyContribution = 0,
    withdrawalRate,
    tax = "none",
  } = inputs;
  const years = retirementAge - currentAge;
  if (![currentAge, retirementAge, pensionAge, otherIncomeAge].every(Number.isInteger)) {
    throw new RangeError("Ages must be whole numbers");
  }
  if (retirementAge < 40 || retirementAge > 70 || years < 1) {
    throw new RangeError("Retirement age must be between 40 and 70 and at least one year after your current age");
  }
  const { rate, invested, pensionFraction, taxOptions, incomeAt, needAt, targetAt, savingsFactor } =
    makePlan({ ...inputs, otherIncomeAge });
  if (!(rate > -1)) {
    throw new RangeError("Expected return must be greater than -100% after inflation");
  }
  const retirementIncome = incomeAt(Infinity);
  const ongoingWithdrawal = needAt(Infinity);
  const ongoingTarget = fireNumber(ongoingWithdrawal, withdrawalRate);
  const target = targetAt(retirementAge);
  const coastNumber = coastFireNumber(target, rate, years);
  const potWithoutContributions = invested * (1 + rate) ** years;

  const totalMonths = years * 12;
  const monthlyRequired = Math.max(0, target - potWithoutContributions) / savingsFactor(totalMonths);
  let fireAge = null;
  let coastMonth = null;
  const series = [];
  for (let month = 0; month <= (100 - currentAge) * 12; month++) {
    const age = currentAge + month / 12;
    const savingMonths = coastMonth ?? month;
    const contributed = monthlyContribution * savingsFactor(savingMonths) * (1 + rate) ** ((month - savingMonths) / 12);
    const balance = invested * (1 + rate) ** (month / 12) + contributed;
    if (fireAge === null && balance >= targetAt(age)) fireAge = age;
    if (month > totalMonths) {
      if (fireAge !== null) break;
      continue;
    }
    const coastRequired = coastFireNumber(target, rate, years - month / 12);
    if (coastMonth === null && balance >= coastRequired) coastMonth = month;
    if (month % 12 === 0 || month === coastMonth) {
      series.push({ age, balance, coastRequired });
    }
  }

  return {
    years,
    invested,
    fireAge,
    monthlyRequired,
    retirementIncome,
    ongoingWithdrawal,
    ongoingTax: tax === "uk" ? incomeTax(retirementIncome + taxOptions.taxableShare * ongoingWithdrawal) : 0,
    pensionFraction,
    ongoingTarget,
    bridge: target - ongoingTarget,
    realRate: rate,
    fireNumber: target,
    coastNumber,
    potWithoutContributions,
    potWithContributions: series.at(-1).balance,
    progress: coastNumber === 0 ? 1 : invested / coastNumber,
    shortfall: Math.max(0, coastNumber - invested),
    reachedCoast: invested >= coastNumber,
    coastAge: coastMonth === null ? null : currentAge + coastMonth / 12,
    series,
  };
}

// Alternative scenarios around the inputs, for the "What if…" results. These
// assume any monthly saving continues until you retire. Ages are fractional
// (by month) and null means not reached by age 100.
export function whatIf(inputs) {
  const { currentAge, retirementAge, monthlyContribution = 0, annualSpending, withdrawalRate } = inputs;
  const base = { ...inputs, otherIncomeAge: inputs.otherIncomeAge ?? retirementAge };
  const planFor = (changes = {}) => makePlan({ ...base, ...changes });
  const potAt = (plan, age, monthly = monthlyContribution) => {
    const months = Math.round((age - currentAge) * 12);
    return plan.invested * (1 + plan.rate) ** (months / 12) + monthly * plan.savingsFactor(months);
  };

  // First month when the pot covers the target for retiring at that age.
  const earliestAge = (changes = {}, monthly = monthlyContribution) => {
    const plan = planFor(changes);
    for (let month = 0; month <= (100 - currentAge) * 12; month++) {
      const age = currentAge + month / 12;
      if (potAt(plan, age, monthly) >= plan.targetAt(age)) return age;
    }
    return null;
  };

  // Highest yearly spending (after tax) that the pot at `age` can support.
  const spendingAt = (age, changes = {}) => {
    const pot = potAt(planFor(changes), age);
    const targetFor = (spending) => planFor({ ...changes, annualSpending: spending }).targetAt(age);
    let low = 0;
    let high = Math.max(1000, pot);
    while (targetFor(high) <= pot && high < 1e12) {
      low = high;
      high *= 2;
    }
    for (let i = 0; i < 100 && high - low > 0.01; i++) {
      const mid = (low + high) / 2;
      if (targetFor(mid) <= pot) low = mid;
      else high = mid;
    }
    return low;
  };

  const plan = planFor();
  const pot = potAt(plan, retirementAge);

  // Lowest withdrawal rate at which the pot at retirement covers the spending.
  const targetForRate = (rate) => planFor({ withdrawalRate: rate }).targetAt(retirementAge);
  let rateNeeded;
  if (targetForRate(100) === 0) rateNeeded = 0;
  else if (targetForRate(100) > pot) rateNeeded = null;
  else {
    let low = 0;
    let high = 100;
    for (let i = 0; i < 60; i++) {
      const mid = (low + high) / 2;
      if (targetForRate(mid) <= pot) high = mid;
      else low = mid;
    }
    rateNeeded = high;
  }

  // Draw the gross withdrawal needed each year, then grow what is left.
  let lastsUntil = null;
  let remaining = pot;
  for (let age = retirementAge; age < 100; age++) {
    const need = plan.needAt(age);
    if (remaining < need) {
      lastsUntil = age + remaining / need;
      break;
    }
    remaining = (remaining - need) * (1 + plan.rate);
  }
  if (lastsUntil === null && remaining === 0 && plan.needAt(100) > 0) lastsUntil = 100;

  const years = retirementAge - currentAge;
  const target = plan.targetAt(retirementAge);
  const retireAt = (age) => ({ age, spending: spendingAt(age) });

  return {
    realRate: plan.rate,
    pot,
    target,
    spending: [retireAt(retirementAge - 1), retireAt(retirementAge), retireAt(retirementAge + 1)],
    withdrawalRate: { needed: rateNeeded, assumed: withdrawalRate },
    lastsUntil,
    earliestAge: earliestAge(),
    latestAge: planFor({ expectedReturn: inputs.expectedReturn - 2 }).rate > -1
      ? earliestAge({ expectedReturn: inputs.expectedReturn - 2 }, 0) : null,
    spendLessAge: earliestAge({ annualSpending: annualSpending * 0.9 }),
    spendMoreAge: earliestAge({ annualSpending: annualSpending * 1.1 }),
    returns: [-2, 0, 2].map((change) => {
      const expectedReturn = inputs.expectedReturn + change;
      const rate = planFor({ expectedReturn }).rate;
      return {
        change,
        expectedReturn,
        coastNumber: rate > -1 ? coastFireNumber(target, rate, years) : null,
        spending: rate > -1 ? spendingAt(retirementAge, { expectedReturn }) : null,
        earliestAge: rate > -1 ? earliestAge({ expectedReturn }) : null,
      };
    }),
  };
}
