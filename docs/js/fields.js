// Form schema: add new inputs here and they are rendered, validated, and
// saved to the shareable URL automatically. `id` is also the URL parameter
// and the key passed to the calculator.
//
// Field kinds: "money" (currency prefix), "percent", "age", "select".
// Optional field properties: `help`, `min`, `max`, `optional` (blank means
// the default), `dependsOn` (field ids), `validate(value, values)` returning an error or null,
// and `when: [selectId, option]` to show the field only while that select has that option.
// Optional group properties: `collapsible` (shown inside <details>), `openIfSet` (start open
// when any of its fields differs from the default), `description`.

export const groups = [
  {
    id: "you",
    title: "About you",
    fields: [
      { id: "currentAge", label: "Current age", kind: "age", default: 50, min: 16, max: 99 },
      {
        id: "retirementAge",
        label: "Target retirement age",
        kind: "age",
        default: 60,
        min: 40,
        max: 70,
        help: "When you want to live off your investments.",
        dependsOn: ["currentAge"],
        validate: (value, values) =>
          values.currentAge === undefined || value >= values.currentAge + 1
            ? null
            : "Must be at least one year after your current age",
      },
    ],
  },
  {
    id: "money",
    title: "Your money",
    fields: [
      {
        id: "investmentMode",
        label: "Enter investments as",
        kind: "select",
        default: "total",
        options: { total: "One total", split: "Pension, ISA and general savings" },
      },
      {
        id: "currentSavings",
        when: ["investmentMode", "total"],
        label: "Invested today",
        kind: "money",
        default: 500000,
        min: 0,
        max: 1000000000,
        help: "Pensions, ISAs and other long-term investments. Leave out your emergency fund.",
      },
      {
        id: "pensionShare",
        when: ["investmentMode", "total"],
        label: "Share held in pensions",
        kind: "percent",
        default: 60,
        min: 0,
        max: 100,
        help: "Used for tax. Pension withdrawals are 25% tax-free and the rest is taxed as income.",
      },
      ...[
        ["pensionSavings", "Private or workplace pension", 300000],
        ["isaSavings", "ISA", 100000],
        ["generalSavings", "General savings", 100000],
      ].map(([id, label, amount]) => ({
        id, label, when: ["investmentMode", "split"], kind: "money", default: amount, min: 0, max: 1000000000,
      })),
      {
        id: "spendingPeriod",
        label: "Enter spending as",
        kind: "select",
        default: "annual",
        options: { annual: "A yearly amount", monthly: "A monthly amount" },
      },
      {
        id: "annualSpending",
        when: ["spendingPeriod", "annual"],
        label: "Yearly spending in retirement",
        kind: "money",
        default: 35000,
        min: 0,
        max: 1000000,
        help: "In today's money, after tax.",
      },
      {
        id: "monthlySpending",
        when: ["spendingPeriod", "monthly"],
        label: "Monthly spending in retirement",
        kind: "money",
        default: 2900,
        min: 0,
        max: 1000000 / 12,
        help: "In today's money, after tax. Multiplied by 12 for the yearly figure.",
      },
      {
        id: "monthlyContribution",
        label: "Monthly saving (optional)",
        kind: "money",
        default: 0,
        min: 0,
        max: 1000000000,
        optional: true,
        help: "The projection stops adding monthly savings once you reach Coast FIRE.",
      },
    ],
  },
  {
    id: "pension",
    title: "State Pension",
    fields: [
      { id: "pensionAge", label: "State Pension age", kind: "age", default: 67, min: 40, max: 100 },
      {
        id: "statePension",
        label: "Annual State Pension",
        kind: "money",
        default: 12548,
        min: 0,
        max: 1000000,
        help: "In today's money, rising with inflation. Assumes the full UK rate (£241.30/week in 2026/27). Adjust to your forecast or enter 0 to exclude.",
      },
    ],
  },
  {
    id: "other-income",
    title: "Other income",
    collapsible: true,
    openIfSet: true,
    description: "Optional. A final salary pension, rental income or other income in retirement.",
    fields: [
      {
        id: "otherIncome",
        label: "Other yearly income (optional)",
        kind: "money",
        default: 0,
        min: 0,
        max: 1000000,
        optional: true,
        help: "Income that continues for life, such as a final salary pension, rental income or royalties. Before tax, in today's money, rising with inflation.",
      },
      {
        id: "otherIncomeAge",
        label: "Other income starts at age",
        kind: "age",
        default: 60,
        min: 16,
        max: 90,
        help: "Use your retirement age or earlier if it is already paid. It only counts from retirement.",
      },
    ],
  },
  {
    id: "assumptions",
    title: "Assumptions",
    collapsible: true,
    description: "Sensible defaults are filled in. Open to adjust.",
    fields: [
      {
        id: "expectedReturn",
        label: "Investment return",
        kind: "percent",
        default: 7,
        min: -10,
        max: 20,
        help: "Average yearly growth before inflation.",
      },
      {
        id: "inflation",
        label: "Inflation",
        kind: "percent",
        default: 2.5,
        min: -5,
        max: 20,
        help: "Subtracted from the return so every figure is in today's money.",
      },
      {
        id: "withdrawalRate",
        label: "Safe withdrawal rate",
        kind: "percent",
        default: 4,
        min: 0.5,
        max: 10,
        help: "Share of your pot you spend each year. 3–4% is common.",
      },
      {
        id: "tax",
        label: "Tax on retirement income",
        kind: "select",
        default: "uk",
        options: { uk: "UK income tax", none: "Ignore tax" },
        help: "2026/27 bands for England, Wales and Northern Ireland, rising with inflation. State Pension, other income and the taxable part of pension withdrawals are taxed. ISA and general savings withdrawals are treated as tax-free.",
      },
    ],
  },
];

export const fields = groups.flatMap((group) => group.fields);
