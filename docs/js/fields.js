// Form schema: add new inputs here and they are rendered, validated, and
// saved to the shareable URL automatically. `id` is also the URL parameter
// and the key passed to the calculator.
//
// Field kinds: "money" (currency prefix), "percent", "age", "select".
// Optional field properties: `help`, `min`, `max`, `optional` (blank means
// the default), `dependsOn` (field ids), and `validate(value, values)` returning an error or null.
// Optional group properties: `collapsible` (shown inside <details>), `description`.

export const CURRENCIES = {
  GBP: "£ Pound sterling",
  USD: "$ US dollar",
  EUR: "€ Euro",
};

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
        mode: "total",
        label: "Invested today",
        kind: "money",
        default: 500000,
        min: 0,
        max: 1000000000,
        help: "Pensions, ISAs and other long-term investments. Leave out your emergency fund.",
      },
      ...[
        ["pensionSavings", "Private or workplace pension", 300000],
        ["isaSavings", "ISA", 100000],
        ["generalSavings", "General savings", 100000],
      ].map(([id, label, amount]) => ({
        id, label, mode: "split", kind: "money", default: amount, min: 0, max: 1000000000,
      })),
      {
        id: "annualSpending",
        label: "Yearly spending in retirement",
        kind: "money",
        default: 35000,
        min: 0,
        max: 1000000,
        help: "In today's money.",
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
        help: "In today's money, rising with inflation. Sterling assumes the full UK rate (£241.30/week in 2026/27). Adjust to your forecast or enter 0 to exclude.",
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
        id: "currency",
        label: "Currency",
        kind: "select",
        default: "GBP",
        options: CURRENCIES,
      },
    ],
  },
];

export const fields = groups.flatMap((group) => group.fields);
