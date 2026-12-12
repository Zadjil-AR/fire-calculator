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

export function coastFire({
  currentAge,
  retirementAge,
  currentSavings,
  investmentMode = "total",
  pensionSavings = 0,
  isaSavings = 0,
  generalSavings = 0,
  pensionAge = 67,
  statePension = 0,
  monthlyContribution = 0,
  annualSpending,
  expectedReturn,
  inflation = 0,
  withdrawalRate,
}) {
  const years = retirementAge - currentAge;
  if (![currentAge, retirementAge, pensionAge].every(Number.isInteger)) {
    throw new RangeError("Ages must be whole numbers");
  }
  if (retirementAge < 40 || retirementAge > 70 || years < 1) {
    throw new RangeError("Retirement age must be between 40 and 70 and at least one year after your current age");
  }
  const rate = realReturn(expectedReturn, inflation);
  if (!(rate > -1)) {
    throw new RangeError("Expected return must be greater than -100% after inflation");
  }

  const invested = investmentMode === "split" ? pensionSavings + isaSavings + generalSavings : currentSavings;
  const pensionIncome = Math.min(annualSpending, statePension);
  const ongoingTarget = fireNumber(annualSpending - pensionIncome, withdrawalRate);
  const unassistedTarget = fireNumber(annualSpending, withdrawalRate);
  // Reserve the missing pension in cash until it starts, but never require more than self-funding.
  const targetAt = (age) => Math.min(unassistedTarget, ongoingTarget + pensionIncome * Math.max(0, pensionAge - age));
  const target = targetAt(retirementAge);
  const coastNumber = coastFireNumber(target, rate, years);
  const potWithoutContributions = invested * (1 + rate) ** years;

  // Future value of one unit saved at each month end.
  const logGrowth = Math.log1p(rate) / 12;
  const monthlyRate = Math.expm1(logGrowth);
  const savingsFactor = (months) => monthlyRate === 0 ? months : Math.expm1(logGrowth * months) / monthlyRate;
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
    pensionIncome,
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
