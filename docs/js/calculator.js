// Core calculation logic: keep pure so it is easy to test and extend.
export function fireNumber(annualExpenses, withdrawalRatePercent) {
  if (!(withdrawalRatePercent > 0)) {
    throw new RangeError("Withdrawal rate must be greater than 0");
  }
  return annualExpenses / (withdrawalRatePercent / 100);
}
