import { coastFire, whatIf } from "./calculator.js";
import { renderChart } from "./chart.js";
import { fields } from "./fields.js";
import { formatMoney, initialValues, moneyFromUrl, readForm, renderForm, restoreForm, setCurrencySymbol, showErrors, syncUrl } from "./form.js";

const $ = (id) => document.getElementById(id);
const form = $("calculator-form");
const results = $("results");
const summaryBar = $("summary-bar");
const touched = new Set();
let resultsInView = false;

renderForm(form, initialValues());
restoreSpendingPrecision();

function restoreSpendingPrecision() {
  const params = new URLSearchParams(window.location.search);
  const annual = params.get("annualSpending");
  const monthly = params.get("monthlySpending");
  if (form.elements.spendingPeriod.value === "monthly" && annual && monthly &&
      Number.isFinite(Number(annual)) && Number(annual) >= 0 &&
      Number(annual) <= fields.find((field) => field.id === "annualSpending").max &&
      Number(monthly) === Number(annual) / 12) {
    const control = form.elements.monthlySpending;
    control.dataset.annualValue = annual;
    control.dataset.exactValue = String(Number(monthly));
    control.value = formatMoney(moneyFromUrl(String(Math.round(Number(monthly) * 100) / 100)));
  }
}

// Carry the spending amount across when switching between yearly and monthly.
form.addEventListener("input", (event) => {
  if (event.target !== form.elements.spendingPeriod) return;
  const monthly = form.elements.spendingPeriod.value === "monthly";
  const from = form.elements[monthly ? "annualSpending" : "monthlySpending"];
  const to = form.elements[monthly ? "monthlySpending" : "annualSpending"];
  const { values, errors } = readForm(form);
  if (errors[from.name]) {
    form.elements.spendingPeriod.value = monthly ? "annual" : "monthly";
    touched.add(from.name);
    event.stopPropagation();
    update();
    return;
  }
  const amount = monthly ? values[from.name] / 12 : Number(from.dataset.annualValue ?? values[from.name] * 12);
  to.value = formatMoney(moneyFromUrl(String(Math.round(amount * 100) / 100)));
  to.dataset.exactValue = String(amount);
  if (monthly) to.dataset.annualValue = String(values[from.name]);
  delete to.dataset.invalidPaste;
}, true);

// The calculator works in yearly spending.
function calculatorInputs(values) {
  return values.spendingPeriod === "monthly"
    ? { ...values, annualSpending: Number(form.elements.monthlySpending.dataset.annualValue ?? values.monthlySpending * 12) }
    : values;
}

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

function formatAge(age) {
  if (age === null) return "Not by 100";
  const months = Math.round((age % 1) * 12);
  return `${Math.floor(age)}${months ? ` years ${months} mo` : ""}`;
}

function renderWhatIf(values, w, fmt) {
  const { money } = fmt;
  const retireAge = values.retirementAge;
  const monthly = values.spendingPeriod === "monthly";
  const spend = (yearly) => monthly ? `${money(yearly / 12)}/month` : `${money(yearly)}/year`;
  const spendOther = (yearly) => monthly ? `${money(yearly)} a year` : `${money(yearly / 12)} a month`;
  const saving = values.monthlyContribution > 0;
  const savingText = saving ? `keep saving ${money(values.monthlyContribution)} a month until you retire` : "save nothing more";
  const vsPlan = (yearly) => {
    const diff = yearly - values.annualSpending;
    if (Math.abs(diff) < 0.5) return "the same as you plan";
    return `${spend(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than you plan`;
  };
  const after = (age) => age === null ? "Your pot doesn't get there by 100"
    : age <= values.currentAge ? "You could already retire" : `In ${duration(age - values.currentAge)}`;
  const [earlier, atTarget, later] = w.spending;
  const needed = w.withdrawalRate.needed;

  setText("what-if-intro",
    `How the picture changes if things turn out differently. These assume you ${savingText}, ` +
    `and spending is after tax in today's money.`);
  const card = (id, title, value, note, current = false) => ({ id, title, value, note, current });
  const spendingCard = (id, title, row, current) =>
    card(id, title, spend(row.spending), `${spendOther(row.spending)}, ${vsPlan(row.spending)}`, current);
  const families = [
    {
      id: "spending",
      title: "What you could spend",
      description: "The most you could spend each year if you retire a year earlier, at your target age, or a year later.",
      cards: [
        spendingCard("earlier", `Retire a year earlier, at ${earlier.age}`, earlier),
        spendingCard("spending", `Retire at ${retireAge} as planned`, atTarget, true),
        spendingCard("later", `Retire a year later, at ${later.age}`, later),
      ],
    },
    {
      id: "age",
      title: "When you could retire",
      description: "The earliest age your pot covers your spending, and how that moves if you spend more or less.",
      cards: [
        card("spend-less", `Spend 10% less (${spend(values.annualSpending * 0.9)})`,
          formatAge(w.spendLessAge), after(w.spendLessAge)),
        card("earliest", `Spend as planned (${spend(values.annualSpending)})`,
          formatAge(w.earliestAge), `${after(w.earliestAge)}, if you ${savingText}`, true),
        card("spend-more", `Spend 10% more (${spend(values.annualSpending * 1.1)})`,
          formatAge(w.spendMoreAge), after(w.spendMoreAge)),
        card("latest", "Worst case: stop saving today and returns are 2% lower",
          formatAge(w.latestAge), `${after(w.latestAge)}. The latest you'd need to work`),
      ],
    },
    {
      id: "withdrawals",
      title: `Drawing from your pot at ${retireAge}`,
      description: `How hard a ${money(w.pot)} pot would have to work to fund your spending.`,
      cards: [
        card("rate", "Withdrawal rate needed",
          needed === null ? "Not achievable" : percent(needed / 100, 2),
          needed === 0 ? "Your State Pension and other income cover your spending"
            : needed === null ? "Your pot can't cover the extra withdrawals before your income starts"
            : `You assumed ${values.withdrawalRate}%` +
              (needed <= values.withdrawalRate ? ", so you have headroom" : ", so you'd need to draw more")),
        card("lasts", "How long your pot lasts",
          w.lastsUntil === null ? "Beyond 100" : `To age ${Math.floor(w.lastsUntil)}`,
          `Drawing what you need each year, with ${percent(w.realRate, 2)} growth after inflation`),
      ],
    },
  ];
  $("what-if-families").replaceChildren(...families.map((family) => {
    const section = document.createElement("section");
    section.className = "what-if-family";
    section.dataset.family = family.id;
    section.setAttribute("aria-labelledby", `what-if-${family.id}-title`);
    const heading = Object.assign(document.createElement("h4"), { id: `what-if-${family.id}-title`, textContent: family.title });
    const description = Object.assign(document.createElement("p"), { className: "what-if-description", textContent: family.description });
    const list = Object.assign(document.createElement("dl"), { className: "stats" });
    list.append(...family.cards.map((item) => {
      const box = document.createElement("div");
      box.dataset.whatIf = item.id;
      if (item.current) box.className = "is-current";
      box.append(...listItems("dt", [item.title]), ...listItems("dd", [item.value]));
      box.append(Object.assign(document.createElement("dd"), { className: "stat-note", textContent: item.note }));
      return box;
    }));
    section.append(heading, description, list);
    return section;
  }));

  setText("returns-spending-head", `Spending you could afford at ${retireAge}`);
  $("returns-table").replaceChildren(...w.returns.map((row) => {
    const tr = document.createElement("tr");
    if (row.change === 0) tr.className = "is-current";
    const label = `${row.expectedReturn}%${row.change === 0 ? " (yours)" : ` (${row.change > 0 ? "+" : "−"}2%)`}`;
    tr.append(...listItems("td", row.coastNumber === null ? [label, "–", "–", "–"] : [
      label, money(row.coastNumber), spend(row.spending), formatAge(row.earliestAge),
    ]));
    return tr;
  }));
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
  setText("stat-fire-age", formatAge(r.fireAge));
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
    const inputs = calculatorInputs(values);
    render(inputs, coastFire(inputs), fmt);
    renderWhatIf(inputs, whatIf(inputs), fmt);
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
  restoreSpendingPrecision();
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
