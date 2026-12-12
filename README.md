# fire-calculator
A Javascript Web page that provides a FIRE calculator with the features that I want. 

## Website

The calculator lives in `docs/` and uses the [Midnight Jekyll theme](https://github.com/pages-themes/midnight). It is a Coast FIRE calculator: it shows how much you need invested today to coast to retirement, your progress, when monthly saving gets you there, and a chart of your projected pot. Deployment uses `.github/workflows/pages.yml`; enable Settings → Pages → Source: GitHub Actions.

Enter a total or split investments into private pension, ISA and general savings (defaulting to £300,000, £100,000 and £100,000 in sterling). All three share a return; tax and private pension access restrictions are not modelled. The calculator shows the total monthly saving needed by retirement and checks for full FIRE monthly through age 100. The projection stops monthly contributions at Coast FIRE. If you don't reach Coast FIRE by your target retirement age, it assumes you keep saving when estimating a later full FIRE age.

Sterling scenarios assume a [full new UK State Pension](https://www.gov.uk/new-state-pension/what-youll-get) of £12,548/year from age 67, held constant after inflation. Adjust both inputs to your forecast. Other currencies default to zero pension. Full FIRE covers spending net of pension at the withdrawal rate, plus a zero-real-growth reserve for missing pension payments before eligibility, capped at the no-pension target.

- `docs/js/calculator.js` – pure calculation logic (all figures in today's money).
- `docs/js/fields.js` – form schema. Add an input here and it is rendered, validated and saved in the shareable URL automatically.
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
