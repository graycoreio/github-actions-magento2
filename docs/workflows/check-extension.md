# MageCheck Extension

A Github Workflow that runs various kinds of quality checks for a Magento Extension.

It installs your extension into a fresh Magento for each Magento version in your matrix and tests it there.

## Usage

Your extension's repository needs a `composer.json` with a `name`. See the [demo package](../../_test/demo-package) for a minimal extension that passes every check.

Create `.github/workflows/check-extension.yml` in your extension's repository:

<!-- x-release-please-start-version -->
```yml
name: Check Extension

on:
  push:
    branches:
      - main # your default branch
  pull_request:
    branches:
      - main # your default branch

jobs:
  compute_matrix:
    runs-on: ubuntu-latest
    outputs:
      matrix: ${{ steps.supported-version.outputs.matrix }}
    steps:
      - uses: graycoreio/github-actions-magento2/supported-version@v9.4.0
        id: supported-version

  check-extension:
    needs: compute_matrix
    uses: graycoreio/github-actions-magento2/.github/workflows/check-extension.yaml@v9.4.0
    with:
      matrix: ${{ needs.compute_matrix.outputs.matrix }}
```
<!-- x-release-please-end -->

The first job, `compute_matrix`, produces the list of Magento versions to test, each with its matching PHP, composer and service versions. This list is the "matrix". The second job runs the checks once per version in it.

Results show up in the checks of each pull request and in the repository's Actions tab.

If your extension has no unit or integration tests yet, turn those checks off, see [Configuration](#configuration).

> [!IMPORTANT]
> Turning these checks off should be temporary. Write [unit](https://developer.adobe.com/commerce/testing/guide/unit/) and [integration](https://developer.adobe.com/commerce/testing/guide/integration/) tests for your extension: they are the only checks here that verify it does what you built it to do, on every Magento version you support. The [demo package](../../_test/demo-package/Test) has a minimal example of each.

### Usage with other Magento versions

By default the matrix holds every Magento Open Source version Adobe currently supports. To change that, pass inputs to the [supported-version action](../../supported-version/README.md), for example to test the latest version only:

<!-- x-release-please-start-version -->
```yml
      - uses: graycoreio/github-actions-magento2/supported-version@v9.4.0
        id: supported-version
        with:
          kind: latest
```
<!-- x-release-please-end -->

### Usage with private packages

If your extension requires packages from a private composer repository, pass your composer credentials. See [Secrets](#secrets).

<!-- x-release-please-start-version -->
```yml
  check-extension:
    needs: compute_matrix
    uses: graycoreio/github-actions-magento2/.github/workflows/check-extension.yaml@v9.4.0
    with:
      matrix: ${{ needs.compute_matrix.outputs.matrix }}
    secrets:
      composer_auth: ${{ secrets.COMPOSER_AUTH }}
```
<!-- x-release-please-end -->

## Features

| Feature                                  | Default | Details                                                                              |
| ---------------------------------------- | ------- | ------------------------------------------------------------------------------------ |
| Unit tests                               | on      | [Checks Run](#checks-run)                                                            |
| Compilation (`setup:di:compile`)         | on      | [Checks Run](#checks-run)                                                            |
| Coding standard                          | on      | [Checks Run](#checks-run)                                                            |
| PHPStan                                  | off     | [Checks Run](#checks-run)                                                            |
| Integration tests                        | on      | [Checks Run](#checks-run)                                                            |
| Playwright E2E tests                     | off     | [E2E Tests](#e2e-tests)                                                              |
| Tests against several Magento versions   | always  | [Usage with other Magento versions](#usage-with-other-magento-versions)              |
| No Magento credentials needed            | always  | Magento is installed from the public [Mage-OS mirror](https://mirror.mage-os.org/)   |
| Composer caching                         | always  | [Inputs](#inputs): `composer_cache_key`, `stamp`                                     |
| Per-check on/off switches                | -       | [Configuration](#configuration)                                                      |
| One status to require for merging        | always  | `Check Extension Success` passes only if every check that ran passed                 |

## Inputs

Defined in [check-extension.yaml](../../.github/workflows/check-extension.yaml).

| Input              | Description                                                                                                                                     | Required | Default                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------- |
| matrix             | The Magento versions to test, as produced by the [supported-version action](../../supported-version/README.md). You do not write this by hand.  | true     | -                           |
| fail-fast          | Same as Github's [fail-fast](https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions#jobsjob_idstrategyfail-fast) | false    | true                        |
| path               | The folder of the extension that you are testing, the one holding its `composer.json`                                                           | false    | .                           |
| magento_repository | Where to install Magento from. The default serves Magento Open Source and Mage-OS without credentials.                                          | false    | https://mirror.mage-os.org/ |
| composer_cache_key | A label inside the composer cache's name. Change it to any other value to force a fresh composer download.                                      | false    | ""                          |
| stamp              | Cache the `vendor/` directory in addition to the Composer download cache                                                                        | false    | false                       |
| extra_requirements | Newline-separated packages to require alongside the extension, see [Extra requirements](#extra-requirements)                                    | false    | ""                          |

### Extra requirements

Most extensions do not need this. Use it with composer's [inline aliases](https://getcomposer.org/doc/articles/aliases.md#require-inline-alias) to test against a newer version of a dependency than the one Magento allows. Add it to the `with:` block of the `check-extension` job:

```yml
    with:
      matrix: ${{ needs.compute_matrix.outputs.matrix }}
      extra_requirements: |
        symfony/mailer:8.0.0 as 7.3.0
```

## Secrets

| Secret        | Description                                                         | Required |
| ------------- | ------------------------------------------------------------------- | -------- |
| composer_auth | Your composer credentials: the contents of your `auth.json`, as-is  | false    |

You only need it when your extension requires packages from a private composer repository, or when you point `magento_repository` at `repo.magento.com`.

To create it, go to your repository's Settings > Secrets and variables > Actions > [New repository secret](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), name it `COMPOSER_AUTH`, and paste the contents of your `auth.json`:

```json
{
  "http-basic": {
    "repo.magento.com": {
      "username": "<public key>",
      "password": "<private key>"
    }
  }
}
```

## Checks Run

Paths are relative to `path`. The job names are spelled exactly as shown, including the underscore in `integration_test`.

| Job name              | Runs by default | Runs on             | What it does                                                                                                                                                                                                                                   |
| --------------------- | --------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unit-test-extension` | yes             | each version        | Runs PHPUnit on `Test/Unit` with Magento's `dev/tests/unit/phpunit.xml.dist`.                                                                                                                                                                  |
| `compile-extension`   | yes             | each version        | Runs `bin/magento setup:di:compile` with your extension installed.                                                                                                                                                                             |
| `coding-standard`     | yes             | latest version only | Runs the [Magento Coding Standard](https://github.com/magento/magento-coding-standard). Uses your `phpcs.xml` (or `.phpcs.xml`, `phpcs.xml.dist`, `.phpcs.xml.dist`) if one exists, otherwise the whole `Magento2` ruleset.                     |
| `phpstan`             | no              | latest version only | Runs [PHPStan](../../phpstan/README.md). Uses your [`phpstan.neon`](https://phpstan.org/config-reference) (or `phpstan.neon.dist`, `phpstan.dist.neon`) if one exists, otherwise a generated config at level 1.                                |
| `integration_test`    | yes             | each version        | Runs PHPUnit on `Test/Integration` with Magento's integration test framework, against a real database, search engine, queue and cache. When it fails, Magento's sandbox directory is uploaded as an artifact named `sandbox-data-<version>`.   |
| `e2e-test`            | no              | each version        | See [E2E Tests](#e2e-tests).                                                                                                                                                                                                                   |

If your extension has no `Test/Unit` or `Test/Integration` folder, turn that job off.

## Configuration

To turn checks on or off, add an optional `.github/check-extension.json` file to your extension's repository. The keys under `jobs` are the job names above:

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-extension.schema.json",
  "jobs": {
    "integration_test": false,
    "phpstan": true
  }
}
```

The `$schema` line gives autocompletion and inline validation in editors that support it. Every option is described in [`check-extension.schema.json`](../../resolve-check-config/check-extension.schema.json).

## E2E Tests

Opt-in. The job installs Magento with your extension, serves it at `http://localhost/` and runs your [Playwright](https://playwright.dev/) suite against it. This goes in the same `.github/check-extension.json`, as does every other `jobs` snippet on this page:

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-extension.schema.json",
  "jobs": {
    "e2e-test": true
  }
}
```

Files your extension needs, relative to `path`:

- `package.json` and `package-lock.json`, with `@playwright/test` as a dependency ([example](../../_test/demo-package/package.json))
- `Test/e2e/playwright.config.ts` ([example](../../_test/demo-package/Test/e2e/playwright.config.ts))
- your tests, under `Test/e2e` ([example](../../_test/demo-package/Test/e2e/storefront/hello-magento.spec.ts)). The example config only picks up specs in a `storefront/` folder.

What the job changes on the installed store:

- The admin captcha and admin secret URL keys are disabled so tests can sign in.
- Admin 2FA stays on unless you turn it off. This form also turns the job on, so it replaces `"e2e-test": true`:

```json
{
  "jobs": {
    "e2e-test": { "disable_admin_2fa": true }
  }
}
```

### E2E - Test data

A fresh install has no products, categories or customers. To get some, add a fixture profile at `Test/e2e/fixtures/profile.xml`. When the file exists, the job runs this before the tests:

```
bin/magento setup:performance:generate-fixtures Test/e2e/fixtures/profile.xml
```

Without the file, nothing is generated.

- [Demo profile](../../_test/demo-package/Test/e2e/fixtures/profile.xml): 20 simple products, one configurable product, two categories.
- [Magento's own profiles](https://github.com/magento/magento2/tree/2.4-develop/setup/performance-toolkit/profiles/ce), for the available settings.

### E2E - Environment variables

The job sets these for you. Read them in your Playwright config and tests.

| Variable                  | Value               | Description                              |
| ------------------------- | ------------------- | ---------------------------------------- |
| `PLAYWRIGHT_BASE_URL`     | `http://localhost/` | Where the store is served                |
| `MAGENTO_ADMIN_USER`      | `admin`             | Admin username                           |
| `MAGENTO_ADMIN_PASSWORD`  | `admin123`          | Admin password                           |
| `MAGENTO_ADMIN_FRONTNAME` | `admin`             | Admin URL path, e.g. `/admin`            |

### E2E - Outputs

Uploaded as an artifact named `e2e-test-<magento version>-<n>`, one per Magento version, downloadable from the workflow run's page for 3 days:

- `playwright-report/`: the Playwright HTML report
- `test-results/`: traces, screenshots and videos of failed tests
- `var/log/` and `var/report/`: what Magento logged during the run
