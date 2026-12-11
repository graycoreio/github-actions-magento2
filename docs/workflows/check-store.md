# MageCheck Store

A Github Workflow that runs various kinds of quality checks for a Magento Store.

It reads the Magento version from your store's committed `composer.lock`, so there are no versions to configure. This is the difference from [MageCheck Extension](./check-extension.md).

## Usage

Create `.github/workflows/check-store.yml` in your store's repository:

<!-- x-release-please-start-version -->
```yml
name: Check Store

on:
  push:
    branches:
      - main # your default branch
  pull_request:
    branches:
      - main # your default branch

jobs:
  check-store:
    uses: graycoreio/github-actions-magento2/.github/workflows/check-store.yaml@v9.4.0
    secrets:
      composer_auth: ${{ secrets.COMPOSER_AUTH }}
```
<!-- x-release-please-end -->

Results show up in the checks of each pull request and in the repository's Actions tab.

### Usage with inputs

[Inputs](#inputs) go in a `with:` block, for example when the store lives in a subfolder. Only the `jobs:` part of the file changes:

<!-- x-release-please-start-version -->
```yml
jobs:
  check-store:
    uses: graycoreio/github-actions-magento2/.github/workflows/check-store.yaml@v9.4.0
    with:
      path: src
    secrets:
      composer_auth: ${{ secrets.COMPOSER_AUTH }}
```
<!-- x-release-please-end -->

### Usage with a store artifact

If an earlier job builds or prepares the store and uploads it as an [artifact](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts), pass the artifact's name and the checks use those files instead of checking out the repository:

<!-- x-release-please-start-version -->
```yml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      # build or prepare the store here
      - uses: actions/upload-artifact@v7
        with:
          name: store
          path: .
          include-hidden-files: true # keeps .github/check-store.json

  check-store:
    needs: build
    uses: graycoreio/github-actions-magento2/.github/workflows/check-store.yaml@v9.4.0
    with:
      store_artifact_name: store
    secrets:
      composer_auth: ${{ secrets.COMPOSER_AUTH }}
```
<!-- x-release-please-end -->

## Features

| Feature                                 | Default | Details                                                                               |
| --------------------------------------- | ------- | ------------------------------------------------------------------------------------- |
| Unit tests w/ PHPunit                   | on      |                                                              |
| Coding standard w/ phpcs                | on      |                                                              |
| Static analysis w/ PHPStan              | off     |                                                              |
| Smoke test of the installed store       | on      |                                                              |
| Playwright E2E tests                    | off     | [E2E Tests](#e2e-tests)                                                               |
| Automatic system requirements           | on      | Read from `composer.lock`, along with the matching PHP, composer and service versions |
| Per-check on/off switches               | -       | [Configuration](#configuration)                                                       |

## Inputs

Defined in [check-store.yaml](../../.github/workflows/check-store.yaml).

| Input               | Description                                                                                                | Required | Default  |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | -------- | -------- |
| path                | The folder of the Magento store that you are testing, the one holding `composer.json` and `composer.lock`  | false    | .        |
| composer_cache_key  | A label inside the composer cache's name. Change it to any other value to force a fresh composer download. | false    | \_mageos |
| store_artifact_name | If provided, download store files from this artifact instead of using actions/checkout                     | false    | ""       |
| stamp               | Cache the `vendor/` directory in addition to the Composer download cache                                   | false    | false    |

## Secrets

| Secret        | Description                                                        | Required |
| ------------- | ------------------------------------------------------------------ | -------- |
| composer_auth | Your composer credentials: the contents of your `auth.json`, as-is | false    |

`composer install` needs it when your store installs from `repo.magento.com` or any other private composer repository. If every package is public (e.g. Mage-OS from its public mirror), remove the `secrets:` block.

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

The first three checks only look at custom code in `app/code`. Code installed through composer is not checked.

| Job name          | Runs by default | What it does                                                                                                                                                                                                                                            |
| ----------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unit-test`       | yes             | Runs PHPUnit on `app/code/*/*/Test/Unit` with Magento's `dev/tests/unit/phpunit.xml.dist`. Passes if there are no tests.                                                                                                                                |
| `coding-standard` | yes             | Runs the [Magento Coding Standard](https://github.com/magento/magento-coding-standard). Uses your `phpcs.xml` (or `.phpcs.xml`, `phpcs.xml.dist`, `.phpcs.xml.dist`) if one exists, otherwise the whole `Magento2` ruleset.                             |
| `phpstan`         | no              | Runs [PHPStan](../../phpstan/README.md). Uses your [`phpstan.neon`](https://phpstan.org/config-reference) (or `phpstan.neon.dist`, `phpstan.dist.neon`) if one exists, otherwise a generated config at level 1. Skipped if `app/code` has no PHP files. |
| `smoke-test`      | yes             | Installs your store on a fresh database, with the services (mysql, search, queue, cache, nginx, php-fpm) its Magento version supports, and checks that the home page loads. Nothing besides the store's code needs to be committed.                     |
| `e2e-test`        | no              | See [E2E Tests](#e2e-tests).                                                                                                                                                                                                                            |

## Configuration

To turn checks on or off, add an optional `.github/check-store.json` file to your store's repository. The keys under `jobs` are the job names above:

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-store.schema.json",
  "jobs": {
    "coding-standard": false,
    "phpstan": true
  }
}
```

The `$schema` line gives autocompletion and inline validation in editors that support it. Every option is described in [`check-store.schema.json`](../../resolve-check-config/check-store.schema.json).

The smoke test can also check the GraphQL endpoint. Leave this out on editions without GraphQL modules, like Mage-OS minimal. This goes in the same file, as does every other `jobs` snippet on this page:

```json
{
  "jobs": {
    "smoke-test": { "probes": ["page", "graphql"] }
  }
}
```

## E2E Tests

Opt-in. The job installs your store, serves it at `http://localhost/` and runs your [Playwright](https://playwright.dev/) suite against it.

```json
{
  "$schema": "https://raw.githubusercontent.com/graycoreio/github-actions-magento2/main/resolve-check-config/check-store.schema.json",
  "jobs": {
    "e2e-test": true
  }
}
```

Files your store needs, relative to `path`:

- `package.json` and `package-lock.json`, with `@playwright/test` as a dependency ([example](../../_test/demo-package/package.json))
- `dev/tests/e2e/playwright.config.ts` ([example](../../_test/demo-package/Test/e2e/playwright.config.ts))
- your tests, under `dev/tests/e2e` ([example](../../_test/demo-package/Test/e2e/storefront/hello-magento.spec.ts)). The example config only picks up specs in a `storefront/` folder.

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

A fresh install has no products, categories or customers. To get some, add a fixture profile at `dev/tests/e2e/fixtures/profile.xml`. When the file exists, the job runs this before the tests:

```
bin/magento setup:performance:generate-fixtures dev/tests/e2e/fixtures/profile.xml
```

Without the file, nothing is generated.

- [Demo profile](../../_test/demo-package/Test/e2e/fixtures/profile.xml): 20 simple products, one configurable product, two categories.
- [Magento's own profiles](https://github.com/magento/magento2/tree/2.4-develop/setup/performance-toolkit/profiles/ce), for the available settings.

### E2E - Environment variables

The job sets these for you. Read them in your Playwright config and tests.

| Variable                  | Value               | Description                   |
| ------------------------- | ------------------- | ----------------------------- |
| `PLAYWRIGHT_BASE_URL`     | `http://localhost/` | Where the store is served     |
| `MAGENTO_ADMIN_USER`      | `admin`             | Admin username                |
| `MAGENTO_ADMIN_PASSWORD`  | `admin123`          | Admin password                |
| `MAGENTO_ADMIN_FRONTNAME` | `admin`             | Admin URL path, e.g. `/admin` |

### E2E - Outputs

Uploaded as an artifact named `e2e-test-<magento version>-<n>`, downloadable from the workflow run's page for 3 days:

- `playwright-report/`: the Playwright HTML report
- `test-results/`: traces, screenshots and videos of failed tests
- `var/log/` and `var/report/`: what Magento logged during the run
