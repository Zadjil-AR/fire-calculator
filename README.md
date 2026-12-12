# fire-calculator
A Javascript Web page that provides a FIRE calculator with the features that I want. 

## Website

The calculator lives in `docs/` and uses the [Midnight Jekyll theme](https://github.com/pages-themes/midnight). It is a Coast FIRE calculator: it shows how much you need invested today to coast to retirement, your progress, when monthly saving gets you there, and a chart of your projected pot. Deployment uses `.github/workflows/pages.yml`; enable Settings → Pages → Source: GitHub Actions.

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
