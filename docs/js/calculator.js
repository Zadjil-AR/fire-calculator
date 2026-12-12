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
  monthlyContribution = 0,
  annualSpending,
  expectedReturn,
  inflation = 0,
  withdrawalRate,
}) {
  const years = retirementAge - currentAge;
  if (!Number.isInteger(currentAge) || !Number.isInteger(retirementAge)) {
    throw new RangeError("Ages must be whole numbers");
  }
  if (retirementAge < 40 || retirementAge > 70 || years < 1) {
    throw new RangeError("Retirement age must be between 40 and 70 and at least one year after your current age");
  }
  const rate = realReturn(expectedReturn, inflation);
  if (!(rate > -1)) {
    throw new RangeError("Expected return must be greater than -100% after inflation");
  }

  const target = fireNumber(annualSpending, withdrawalRate);
  const coastNumber = coastFireNumber(target, rate, years);
  const potWithoutContributions = currentSavings * (1 + rate) ** years;

  // Monthly simulation so contributions and the Coast date resolve to the month.
  const monthlyRate = (1 + rate) ** (1 / 12) - 1;
  const totalMonths = years * 12;
  let balance = currentSavings;
  let coastMonth = balance >= coastNumber ? 0 : null;
  const series = [{ age: currentAge, balance, coastRequired: coastNumber }];
  for (let month = 1; month <= totalMonths; month++) {
    balance = balance * (1 + monthlyRate) + monthlyContribution;
    const coastRequired = coastFireNumber(target, rate, years - month / 12);
    if (coastMonth === null && balance >= coastRequired) coastMonth = month;
    if (month % 12 === 0 || month === totalMonths) {
      series.push({ age: currentAge + month / 12, balance, coastRequired });
    }
  }

  return {
    years,
    realRate: rate,
    fireNumber: target,
    coastNumber,
    potWithoutContributions,
    potWithContributions: balance,
    progress: coastNumber === 0 ? 1 : currentSavings / coastNumber,
    shortfall: Math.max(0, coastNumber - currentSavings),
    reachedCoast: currentSavings >= coastNumber,
    coastAge: coastMonth === null ? null : currentAge + coastMonth / 12,
    series,
  };
}
