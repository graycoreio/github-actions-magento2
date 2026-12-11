# MageCheck Store

A Github Workflow that runs various kinds of quality checks for a Magento Store.

Unlike [MageCheck Extension](./check-extension.md), this workflow automatically detects the Magento version from your store's `composer.lock` — no matrix computation required in the calling workflow.

## Inputs

See the [check-store.yaml](../../.github/workflows/check-store.yaml)

| Input               | Description                                                                            | Required | Default   |
| ------------------- | -------------------------------------------------------------------------------------- | -------- | --------- |
| path                | The folder of the Magento store that you are testing                                   | false    | .         |
| composer_cache_key  | A key to version the composer cache. Can be incremented if you need to bust the cache. | false    | \_mageos  |
| store_artifact_name | If provided, download store files from this artifact instead of using actions/checkout | false    | ""        |

## Secrets

| Input         | Description                                                                                                                             | Required | Default |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- |
| composer_auth | Your composer credentials (typically a stringified json object of the contents of your auth.json)                                       | false    | NULL    |

## Checks Run

- **Unit Tests** — runs PHPUnit against custom code in `app/code`. Skipped automatically if no test files are found.
- **Coding Standard** — runs the Magento Coding Standard against `app/code`. Uses your `phpcs.xml` (or `.phpcs.xml`, `phpcs.xml.dist`, `.phpcs.xml.dist`) if one exists, otherwise a sensible default is generated.
- **PHPStan** — Runs [PHPStan](../../phpstan/README.md) against `app/code`. Uses your [`phpstan.neon`](https://phpstan.org/config-reference) (or `phpstan.neon.dist`, `phpstan.dist.neon`) if one exists, otherwise a sensible default is generated.
- **Smoke Test** — boots your store against the supported-version service set (mysql, search, queue, cache, nginx, php-fpm) and runs the smoke probes against it.
- **E2E Tests** — opt-in, see [E2E Tests](#e2e-tests).

## Configuration

Each check can be toggled on/off through an optional `.github/check-store.json` file in the repo that calls this workflow.

You can learn more about this file here in the [`resolve-check-config` action.](../../resolve-check-config/README.md): 

Reference the published JSON Schema with `$schema` to get autocompletion and inline validation in editors that support it — see [`check-store.schema.json`](../../resolve-check-config/check-store.schema.json):

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-store.schema.json",
  "jobs": {
    "coding-standard": false
  }
}
```

## E2E Tests

Opt-in. Runs the [Playwright](https://playwright.dev/) suite in `dev/tests/e2e` against an installed store served at `http://localhost/`. See the [demo suite](../../_test/demo-package/Test/e2e).

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-store.schema.json",
  "jobs": {
    "e2e-test": true
  }
}
```

- The store needs a `package.json` with `@playwright/test` and a `package-lock.json` at its root. The Playwright config lives in `dev/tests/e2e`.
- The admin captcha and admin secret URL keys are disabled so tests can sign in.
- Admin 2FA stays on unless you turn it off, see `disable_admin_2fa` in [`check-store.schema.json`](../../resolve-check-config/check-store.schema.json).

### E2E - Test data

A fresh install has no products, categories or customers. To get some, add a fixture profile at `dev/tests/e2e/fixtures/profile.xml`. When the file exists, the job runs this before the tests:

```
bin/magento setup:performance:generate-fixtures dev/tests/e2e/fixtures/profile.xml
```

Without the file, nothing is generated.

- [Demo profile](../../_test/demo-package/Test/e2e/fixtures/profile.xml): 20 simple products, one configurable product, two categories.
- [Magento's own profiles](https://github.com/magento/magento2/tree/2.4-develop/setup/performance-toolkit/profiles/ce), for the available settings.

### E2E - Environment variables

| Variable                  | Value               | Description                              |
| ------------------------- | ------------------- | ---------------------------------------- |
| `PLAYWRIGHT_BASE_URL`     | `http://localhost/` | Where the store is served                |
| `MAGENTO_ADMIN_USER`      | `admin`             | Admin username                           |
| `MAGENTO_ADMIN_PASSWORD`  | `admin123`          | Admin password                           |
| `MAGENTO_ADMIN_FRONTNAME` | `admin`             | Admin URL path, e.g. `/admin`            |

### E2E - Outputs

- `playwright-report/`: the Playwright HTML report
- `test-results/`: traces, screenshots and videos of failed tests
- `var/log/` and `var/report/`: what Magento logged during the run

## Usage

```yml
name: Check Store

on:
  push:
    branches:
      - main
  pull_request:
    branches:
      - main

jobs:
  check-store:
    uses: graycoreio/github-actions-magento2/.github/workflows/check-store.yaml@v9.3.0 # x-release-please-version
    secrets:
      composer_auth: ${{ secrets.COMPOSER_AUTH }}
```

### Usage with a store artifact

If your pipeline builds or prepares the store in a prior job and uploads it as an artifact, you can pass the artifact name instead of relying on `actions/checkout`:

```yml
jobs:
  check-store:
    uses: graycoreio/github-actions-magento2/.github/workflows/check-store.yaml@v9.3.0 # x-release-please-version
    secrets:
      composer_auth: ${{ secrets.COMPOSER_AUTH }}
```
