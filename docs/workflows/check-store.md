# MageCheck Store

A Github Workflow that runs various kinds of quality checks for a Magento Store.

It reads the Magento version from your store's `composer.lock` and tests the store on that version.

Checking a single extension instead? Use [MageCheck Extension](./check-extension.md).

## Usage

Your store's repository needs a committed `composer.json` and `composer.lock`.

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

`COMPOSER_AUTH` is a secret you create, see [Secrets](#secrets). Remove the `secrets:` block if every package your store installs is public.

Results show up in the checks of each pull request and in the repository's Actions tab.

If the coding standard fails on code you already have, add a `phpcs.xml` that fits your store or turn the check off, see [Configuration](#configuration).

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

## Checks

The first three checks only look at custom code in `app/code`. Code installed through composer is not checked.

| Job name          | Runs by default | What it does                                                                                                                                                                                                                                            |
| ----------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unit-test`       | yes             | Runs PHPUnit on `app/code/*/*/Test/Unit` with Magento's `dev/tests/unit/phpunit.xml.dist`. Passes if there are no tests.                                                                                                                                |
| `coding-standard` | yes             | Runs the [Magento Coding Standard](https://github.com/magento/magento-coding-standard). Uses your `phpcs.xml` (or `.phpcs.xml`, `phpcs.xml.dist`, `.phpcs.xml.dist`) if one exists, otherwise the whole `Magento2` ruleset.                             |
| `phpstan`         | no              | Runs [PHPStan](../../phpstan/README.md). Uses your [`phpstan.neon`](https://phpstan.org/config-reference) (or `phpstan.neon.dist`, `phpstan.dist.neon`) if one exists, otherwise a generated config at level 1. Skipped if `app/code` has no PHP files. |
| `smoke-test`      | yes             | Installs your store on a fresh database, with the services (mysql, search, queue, cache, nginx, php-fpm) its Magento version supports, and checks that the home page responds with a page title. No database dump or `env.php` is needed.                     |
| `e2e-test`        | no              | See [E2E Tests](#e2e-tests).                                                                                                                                                                                                                            |

## Features

| Feature                                 | Details                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| Automatic system requirements           | Read from `composer.lock`, along with the matching PHP, composer and service versions |
| Per-check on/off switches               | [Configuration](#configuration)                                                       |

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

You only need it when your store requires packages from `repo.magento.com` or another private composer repository. If every package is public (e.g. Mage-OS from its public mirror), remove the `secrets:` block.

To create it, go to your repository's Settings > Secrets and variables > Actions > [New repository secret](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), name it `COMPOSER_AUTH`, and paste the contents of your `auth.json`. For `repo.magento.com` the keys are your [Adobe authentication keys](https://experienceleague.adobe.com/en/docs/commerce-operations/installation-guide/prerequisites/authentication-keys):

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

## Configuration

To turn checks on or off, add an optional `.github/check-store.json` file to your store's repository. The keys under `jobs` are the job names in [Checks](#checks):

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

Every other `jobs` snippet on this page adds its keys to the `jobs` object of this same file, which stays at the root of the repository.

`probes` lists what the smoke test requests, by default only the home page (`page`). Add `graphql` to also query the GraphQL endpoint. Leave it out on editions without GraphQL modules, like Mage-OS minimal:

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

Files your store needs, in its root folder:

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

The job runs `npm ci`, installs Playwright's Chromium, and runs `npx playwright test --config dev/tests/e2e`.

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

Uploaded whether the tests pass or fail, as an artifact named `e2e-test-<magento version>-<n>` (`<n>` is the job's number), downloadable from the workflow run's page for 3 days:

- `playwright-report/`: the Playwright HTML report
- `test-results/`: traces, screenshots and videos of failed tests
- `var/log/` and `var/report/`: what Magento logged during the run
