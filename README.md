# fire-calculator
A Javascript Web page that provides a FIRE calculator with the features that I want. 

## Website

The calculator lives in `docs/` and uses the [Midnight Jekyll theme](https://github.com/pages-themes/midnight). Calculation logic is in `docs/js/calculator.js`, and the form behavior is in `docs/js/app.js`. Deployment uses `.github/workflows/pages.yml`; enable Settings → Pages → Source: GitHub Actions.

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
