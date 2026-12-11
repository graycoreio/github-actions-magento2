# MageCheck Extension

A Github Workflow that runs various kinds of quality checks for a Magento Extension.

## Inputs

See the [check-extension.yaml](../../.github/workflows/check-extension.yaml)

| Input              | Description                                                                                                                                     | Required | Default                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------- |
| matrix             | JSON string of [version matrix for Magento](./#matrix-format)                                                                                   | true     | NULL                        |
| fail-fast          | Same as Github's [fail-fast](https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions#jobsjob_idstrategyfail-fast) | false    | true                        |
| path               | The folder of the Magento store or extension that you are testing                                                                               | false    | .                           |
| magento_repository | Where to install Magento from                                                                                                                   | false    | https://mirror.mage-os.org/ |
| composer_cache_key | A key to version the composer cache. Can be incremented if you need to bust the cache.                                                          | false    | \_mageos                    |
| extra_requirements | Newline-separated packages to require alongside the extension, see [Extra requirements](#extra-requirements)                                    | false    | ''                          |

### Matrix Format

The Magento matrix format outlined by the [supported versions action.](https://github.com/graycoreio/github-actions-magento2/tree/main/supported-version/supported.json)

### Extra requirements

Use [inline aliases](https://getcomposer.org/doc/articles/aliases.md#require-inline-alias) to test against a dependency the platform pins lower:

```yml
    with:
      matrix: ${{ needs.compute_matrix.outputs.matrix }}
      extra_requirements: |
        symfony/mailer:8.0.0 as 7.3.0
```

## Configuration

Each check can be toggled on/off through an optional `.github/check-extension.json` file in the repo that calls this workflow.

You can learn more about this file here in the [`resolve-check-config` action.](../../resolve-check-config/README.md): 

Reference the published JSON Schema with `$schema` to get autocompletion and inline validation in editors that support it — see [`check-extension.schema.json`](../../resolve-check-config/check-extension.schema.json):

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-extension.schema.json",
  "jobs": {
    "integration_test": false
  }
}
```

## E2E Tests

Opt-in. Runs the [Playwright](https://playwright.dev/) suite in `Test/e2e` against an installed store served at `http://localhost/`. See the [demo suite](../../_test/demo-package/Test/e2e).

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-extension.schema.json",
  "jobs": {
    "e2e-test": true
  }
}
```

- The extension needs a `package.json` with `@playwright/test` and a `package-lock.json` at its root. The Playwright config lives in `Test/e2e`.
- The admin captcha and admin secret URL keys are disabled so tests can sign in.
- Admin 2FA stays on unless you turn it off, see `disable_admin_2fa` in [`check-extension.schema.json`](../../resolve-check-config/check-extension.schema.json).

### E2E - Test data

A fresh install has no products, categories or customers. To get some, add a fixture profile at `Test/e2e/fixtures/profile.xml`. When the file exists, the job runs this before the tests:

```
bin/magento setup:performance:generate-fixtures Test/e2e/fixtures/profile.xml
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

<!-- x-release-please-start-version -->
```yml
name: Unit Test

on:
  push:
    branches:
      - main
  pull_request:
    branches:
      - main

jobs:
  compute_matrix:
    runs-on: ubuntu-latest
    outputs:
      matrix: ${{ steps.supported-version.outputs.matrix }}
    steps:
      - uses: actions/checkout@v6
      - uses: graycoreio/github-actions-magento2/supported-version@v9.4.0
        id: supported-version
      - run: echo ${{ steps.supported-version.outputs.matrix }}
  check-extension:
    needs: compute_matrix
    uses: graycoreio/github-actions-magento2/.github/workflows/check-extension.yaml@v9.4.0
    with:
      matrix: ${{ needs.compute_matrix.outputs.matrix }}
```
<!-- x-release-please-end -->
