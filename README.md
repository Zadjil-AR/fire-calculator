# fire-calculator
A Javascript Web page that provides a FIRE calculator with the features that I want. 

## Website

The calculator lives in `docs/` and uses the [Midnight Jekyll theme](https://github.com/pages-themes/midnight). It is a Coast FIRE calculator: it shows how much you need invested today to coast to retirement, your progress, when monthly saving gets you there, and a chart of your projected pot. Deployment uses `.github/workflows/pages.yml`; enable Settings → Pages → Source: GitHub Actions.

Enter a total or split investments into private pension, ISA and general savings (defaulting to £300,000, £100,000 and £100,000). All amounts are in GBP. All three share a return; private pension access restrictions are not modelled. The calculator shows the total monthly saving needed by retirement and checks for full FIRE monthly through age 100. The projection stops monthly contributions at Coast FIRE. If you don't reach Coast FIRE by your target retirement age, it assumes you keep saving when estimating a later full FIRE age.

Retirement spending can be entered as a yearly or monthly amount ("Enter spending as"); switching converts the current figure, and monthly spending is multiplied by 12 for the calculation.

The results include a **What if…** section, which assumes any monthly saving continues until you retire. Related results are grouped so they can be compared side by side, with your plan highlighted:

- **What you could spend** – affordable yearly spending if you retire a year earlier, at your target age, or a year later.
- **When you could retire** – the earliest retirement age if you spend 10% less, as planned, or 10% more, plus a worst case (stop saving today and returns 2% lower) showing the latest you'd need to work.
- **Drawing from your pot** – the withdrawal rate your pot would need at retirement and how long it lasts.
- **If investment returns differ** – the Coast FIRE number, affordable spending and earliest retirement with returns 2% lower, as entered, and 2% higher.

Scenarios assume a [full new UK State Pension](https://www.gov.uk/new-state-pension/what-youll-get) of £12,548/year from age 67, held constant after inflation. Adjust both inputs to your forecast.

Optional other income (for example a final salary pension, rental income or royalties) sits in a collapsible section that opens automatically when a shared link sets it. It is entered before tax in today's money with a start age up to 90. Like the State Pension it rises with inflation, continues for life, and counts only from retirement. The Full FIRE target is the minimum of funding the retirement-age withdrawal indefinitely and, for each income-start stage, funding the remaining withdrawal indefinitely plus the extra withdrawals before that stage, assuming zero real growth for those extra withdrawals. The difference from the ongoing pot is additional funding, not necessarily a reserve until all income starts.

Spending is entered after tax. By default the calculator applies UK income tax (2026/27 England, Wales and Northern Ireland bands, assumed to rise with inflation) and works out the gross yearly withdrawal needed. State Pension and other income are taxed in full; withdrawals come from each account in proportion to its balance (or the "Share held in pensions" input for a single total), with 25% of pension withdrawals tax-free and ISA and general savings withdrawals tax-free. Scottish rates, the lump sum allowance, and capital gains or dividend tax are not modelled. Choose "Ignore tax" under Assumptions to switch it off.

- `docs/js/calculator.js` – pure calculation logic (all figures in today's money), including `whatIf()` for the alternative scenarios.
- `docs/js/fields.js` – form schema. Add an input here and it is rendered, validated and saved in the shareable URL automatically. Use `when: [selectId, option]` to show a field only for one option of a select.
- `docs/js/form.js` – renders the form from the schema, validation and URL state.
- `docs/js/chart.js` – dependency-free SVG chart.
- `docs/js/app.js` – wires the form to the results.

To preview locally with Ruby 4.0 and Bundler:

```sh
bundle install
bundle exec jekyll serve --source docs --destination _site
```

Open <http://localhost:4000/fire-calculator/>.

## Checking changes

GitHub Actions builds the Jekyll site and runs a Chromium smoke test on branch pushes and pull requests. A push to `main` or a manual workflow run deploys the tested build only if the check passes.

After `bundle install`, run the check locally with Node.js 24:

```sh
npm ci
npx playwright install chromium
npm test
```
