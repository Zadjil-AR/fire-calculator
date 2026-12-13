import { coastFire } from "./calculator.js";
import { renderChart } from "./chart.js";
import { fields } from "./fields.js";
import { initialValues, readForm, renderForm, restoreForm, setCurrencySymbol, showErrors, syncUrl } from "./form.js";

const $ = (id) => document.getElementById(id);
const form = $("calculator-form");
const results = $("results");
const summaryBar = $("summary-bar");
const touched = new Set();
let resultsInView = false;

renderForm(form, initialValues());

function formatters() {
  const currency = "GBP";
  const money = new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 });
  const compact = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const symbol = money.formatToParts(0).find((part) => part.type === "currency").value;
  return { money: (v) => money.format(v), compact: (v) => compact.format(v), symbol };
}

const percent = (v, digits = 1) =>
  new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: digits }).format(v);

function duration(years) {
  const months = Math.round(years * 12);
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [];
  if (y) parts.push(`${y} year${y === 1 ? "" : "s"}`);
  if (m) parts.push(`${m} month${m === 1 ? "" : "s"}`);
  return parts.join(" ") || "under a month";
}

function setText(id, text) {
  $(id).textContent = text;
}

function listItems(tag, rows) {
  return rows.map((text) => Object.assign(document.createElement(tag), { textContent: text }));
}

function status(state, title, body) {
  $("status").dataset.state = state;
  setText("status-title", title);
  setText("status-body", body);
}

function render(values, r, fmt) {
  const { money } = fmt;
  const retireAge = values.retirementAge;

  setText("coast-number", money(r.coastNumber));
  setText(
    "coast-caption",
    `Have this invested today, add nothing more, and it grows to ${money(r.fireNumber)} by age ${retireAge}.`
  );

  if (r.reachedCoast) {
    status(
      "reached",
      "You've reached Coast FIRE",
      `Without saving another penny, your ${money(r.invested)} could grow to ` +
        `${money(r.potWithoutContributions)} by age ${retireAge}, ` +
        `${money(r.potWithoutContributions - r.fireNumber)} more than you need.`
    );
  } else if (r.coastAge !== null && values.monthlyContribution > 0) {
    status(
      "on-track",
      `On track to coast at age ${Math.floor(r.coastAge)}`,
      `Saving ${money(values.monthlyContribution)} a month, you'd reach Coast FIRE in ` +
        `${duration(r.coastAge - values.currentAge)}. After that you could stop saving for retirement.`
    );
  } else {
    status(
      "not-yet",
      "Not at Coast FIRE yet",
      `You need ${money(r.shortfall)} more invested today. ` +
        (values.monthlyContribution > 0
          ? `At ${money(values.monthlyContribution)} a month you wouldn't get there by age ${retireAge}.`
          : "Without monthly saving, you would miss your target.")
    );
  }

  $("required-saving").hidden = r.reachedCoast;
  setText("required-saving", `To reach full FIRE by age ${retireAge}, save ${money(Math.ceil(r.monthlyRequired))} a month in total.`);

  const filled = Math.min(r.progress, 1);
  setText("progress-percent", percent(r.progress));
  $("progress-fill").style.width = `${(filled * 100).toFixed(1)}%`;
  $("progress-bar").setAttribute("aria-valuenow", Math.round(filled * 100));
  setText("progress-saved", `${money(r.invested)} invested`);
  setText("progress-target", `${money(r.coastNumber)} target`);

  const gap = r.potWithoutContributions - r.fireNumber;
  setText("stat-fire", money(r.fireNumber));
  setText("stat-fire-note", r.retirementIncome || r.ongoingTax
    ? `At ${retireAge}, drawing ${money(r.ongoingWithdrawal)}/year once all income has started`
    : `${money(values.annualSpending)} ÷ ${values.withdrawalRate}%`);
  const extraMonths = Math.round((r.fireAge % 1) * 12);
  setText("stat-fire-age", r.fireAge === null ? "Not by 100"
    : `${Math.floor(r.fireAge)}${extraMonths ? ` years ${extraMonths} mo` : ""}`);
  const monthlySaving = money(values.monthlyContribution);
  const isSaving = !r.reachedCoast && values.monthlyContribution > 0;
  setText("stat-fire-age-note", r.fireAge === values.currentAge ? "Already reached"
    : !isSaving ? "Without further saving"
    : r.coastAge !== null ? "Assumes saving stops at Coast FIRE"
    : `If you keep saving ${monthlySaving} a month`);
  setText("stat-no-contrib", money(r.potWithoutContributions));
  setText("stat-no-contrib-note", gap >= 0 ? `${money(gap)} spare` : `${money(-gap)} short`);
  setText("stat-contrib", money(r.potWithContributions));
  setText("stat-contrib-note", r.reachedCoast ? "No further saving needed: already at Coast FIRE"
    : !isSaving ? "No monthly saving entered"
    : r.coastAge === null || r.coastAge === retireAge ? `${monthlySaving} a month through age ${retireAge}`
    : `${monthlySaving} a month for ${duration(r.coastAge - values.currentAge)}, then growth only`);
  setText("stat-real", percent(r.realRate, 2));
  setText("stat-real-note", `${values.expectedReturn}% return, ${values.inflation}% inflation`);

  renderChart($("chart"), r, {
    formatCompact: fmt.compact,
    label:
      `Chart from age ${values.currentAge} to ${retireAge}: your pot grows to ${money(r.potWithContributions)}, ` +
      `compared with the ${money(r.fireNumber)} you need at retirement.`,
  });

  $("year-table").replaceChildren(
    ...r.series.filter((point) => Number.isInteger(point.age)).map((point) => {
      const row = document.createElement("tr");
      if (point.balance >= point.coastRequired) row.className = "is-coasting";
      row.append(...listItems("td", [Math.round(point.age), money(point.balance), money(point.coastRequired)]));
      return row;
    })
  );

  const incomeNames = [
    values.statePension > 0 && `State Pension (age ${values.pensionAge})`,
    values.otherIncome > 0 && `other income (age ${values.otherIncomeAge})`,
  ].filter(Boolean);
  $("workings").replaceChildren(
    ...listItems("li", [
      `Growth after inflation: (1 + ${values.expectedReturn}%) ÷ (1 + ${values.inflation}%) − 1 = ${percent(r.realRate, 2)}`,
      `Yearly withdrawal once all income has started: ${money(r.ongoingWithdrawal)}. With ${money(r.retirementIncome)} State Pension and other income, ` +
        `less ${money(r.ongoingTax)} income tax, this covers ${money(values.annualSpending)} spending.`,
      values.tax === "uk"
        ? `Tax: UK income tax (£12,570 personal allowance, then 20%, 40% and 45%), with bands rising with inflation. ` +
          `${percent(r.pensionFraction, 0)} of each withdrawal comes from pensions, of which 25% is tax-free. ISA and general savings withdrawals are treated as tax-free.`
        : "Tax: ignored.",
      `Ongoing pot: ${money(r.ongoingWithdrawal)} ÷ ${values.withdrawalRate}% = ${money(r.ongoingTarget)}`,
      `Full FIRE at ${retireAge}: ${money(r.ongoingTarget)} ongoing pot + ${money(r.bridge)} additional funding = ${money(r.fireNumber)}. ` +
        `This is the minimum of funding the retirement-age withdrawal indefinitely and funding the withdrawal indefinitely at each income-start stage${incomeNames.length ? ` (${incomeNames.join(" and ")})` : ""}, plus the extra withdrawals before that stage, assuming zero real growth for those extra withdrawals.`,
      "Full FIRE age is the first month your pot meets the target for retiring then, adjusting the stage-funding target for the time left until each income starts. Monthly saving stops at Coast FIRE; if you miss Coast FIRE by your target age, the projection assumes you keep saving.",
      `Coast FIRE number: ${money(r.fireNumber)} ÷ (1 + ${percent(r.realRate, 2)})^${r.years} = ${money(r.coastNumber)}`,
      r.coastNumber === 0
        ? "Progress: no investment is needed to cover the spending gap."
        : `Progress: ${money(r.invested)} ÷ ${money(r.coastNumber)} = ${percent(r.progress)}`,
    ])
  );

  setText("summary-number", money(r.coastNumber));
  setText("summary-progress", `${percent(r.progress, 0)} there`);
}

function update() {
  const { values, errors } = readForm(form);
  const fmt = formatters();
  setCurrencySymbol(form, fmt.symbol);
  showErrors(form, errors, touched);

  if (Object.keys(errors).length) {
    results.dataset.stale = "";
    setText("summary-number", "–");
    setText("summary-progress", "Check your inputs");
  } else {
    syncUrl(form);
    delete results.dataset.stale;
    render(values, coastFire(values), fmt);
    results.hidden = false;
  }
  summaryBar.hidden = resultsInView || results.hidden;
}

// Errors appear once a field is committed (change/blur), not on every keystroke.
form.addEventListener("input", update);
function touchCommittedField(name) {
  touched.add(name);
  const { errors } = readForm(form);
  for (const field of fields) {
    if (field.dependsOn?.includes(name) && errors[field.id]) touched.add(field.id);
  }
}
form.addEventListener("change", (event) => {
  touchCommittedField(event.target.name);
  update();
});
form.addEventListener("focusout", (event) => {
  if (!event.target.name) return;
  touchCommittedField(event.target.name);
  showErrors(form, readForm(form).errors, touched);
});
form.addEventListener("submit", (event) => event.preventDefault());

function revealLoadedErrors() {
  const errors = readForm(form).errors;
  for (const field of fields) {
    if (!errors[field.id]) {
      touched.delete(field.id);
      continue;
    }
    const group = form.elements[field.id].closest("details");
    if (group) group.open = true;
  }
  showErrors(form, errors, touched);
}

window.addEventListener("popstate", () => {
  const values = initialValues();
  restoreForm(form, values);
  touched.clear();
  for (const control of form.querySelectorAll("[name]")) touched.add(control.name);
  update();
  revealLoadedErrors();
});

// Keep the headline number visible on small screens while editing.
new IntersectionObserver(([entry]) => {
  resultsInView = entry.isIntersecting;
  summaryBar.hidden = resultsInView || results.hidden;
}).observe(results);

// Show problems with values loaded from a shared link straight away.
for (const control of form.querySelectorAll("[name]")) touched.add(control.name);
update();
revealLoadedErrors();
