# PHPStan Action

A Github Action that runs [PHPStan](https://phpstan.org/) with the [Magento PHPStan extension](https://github.com/bitExpert/phpstan-magento).

> [!NOTE]
> PHPStan resolves classes through Composer's autoloader. Point `working-directory` at a project where `composer install` has already run, so `Magento\...` references resolve.

## Inputs

See the [action.yml](./action.yml)

## Configuration

If `working-directory` contains a [`phpstan.neon`](https://phpstan.org/config-reference), `phpstan.neon.dist`, or `phpstan.dist.neon`, that file is used as-is and `path`/`level` are ignored. Otherwise a config is generated that includes the Magento extension, analyzes `path` at `level`, and excludes `vendor/`, `generated/`, `var/`, `dev/`, and `setup/` (unless `path` is itself inside `vendor/`). The generated config lives outside the checkout, so your repository is left untouched.

Integration and API tests are excluded when `working-directory` has no `dev/tests/integration/framework` — `Magento\TestFramework` ships inside a Magento install, so analyzing an extension against its own dependencies cannot resolve it. Point `working-directory` at a Magento root and they are analyzed.

## Usage

The caller is responsible for checking out the repository, setting up PHP, and installing dependencies before calling this action.

<!-- x-release-please-start-version -->
```yml
name: PHPStan

on:
  push:
    branches:
    - main
  pull_request:
    branches:
    - main

jobs:
  phpstan:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v7

    - uses: shivammathur/setup-php@v2
      with:
        php-version: '8.3'
        tools: composer:v2
        coverage: none

    - run: composer install

    - uses: graycoreio/github-actions-magento2/phpstan@v9.5.0
      with:
        path: app/code # Optional, defaults to .
        level: 2 # Optional, defaults to 1.
        error_format: github # Optional, emits workflow annotations instead of a table.
```
<!-- x-release-please-end -->

## Extension mode

Set `extension_path` to opt in. It is an absolute path or a path relative to `GITHUB_WORKSPACE`. Point `working-directory` at an installed Magento containing the extension. The action passes Magento's `vendor/autoload.php` to PHPStan and runs from the Magento root.

<!-- x-release-please-start-version -->
```yaml
- uses: graycoreio/github-actions-magento2/phpstan@v9.5.0
  id: phpstan
  with:
    working-directory: ${{ steps.setup-magento.outputs.path }}
    extension_path: .
    version: auto
    error_format: github
```
<!-- x-release-please-end -->

Tools live under `RUNNER_TEMP` (falling back to `${TMPDIR:-/tmp}`), keyed by the PHPStan constraint, `phpstan_magento_version` and PHP major/minor version. Extension mode never installs tools into either project. `version: auto` reads the extension's `require-dev.phpstan/phpstan`, then `require.phpstan/phpstan`, falling back to `^2.0`. An explicit version always wins in extension mode. The existing default remains `^2`; legacy mode still reuses installed tools.

Config discovery checks `extension_path` for `phpstan.neon`, `phpstan.neon.dist`, then `phpstan.dist.neon`. An explicit `configuration` keeps its existing meaning: absolute or relative to `working-directory`. The generated wrapper includes the isolated Magento extension's `extension.neon` first, then your repository config; remove an existing `includes: - vendor/bitexpert/phpstan-magento/extension.neon` entry from your repository config when using extension mode. The action warns if the config text still contains that include path. The `configuration` output points to this wrapper, and the selected repository config is printed on stderr. Includes and paths inside a repository config keep PHPStan's normal resolution relative to that config. `%currentWorkingDirectory%` and relative paths in `args` resolve against the Magento root in extension mode.

Without a config, extension mode generates one including the isolated Magento extension and lists the extension's top-level PHP files and directories. It skips hidden entries, `vendor`, `generated`, `var`, `dev`, `setup`, Magento itself and any top-level directory containing Magento. Extensions installed inside Magento (in `app/code` or `vendor`) retain their own analysis entries. Tests remain included. The legacy `path` input is unused in extension mode. This prevents a nested `_ghamagento` and its checkout symlink from being walked during default analysis. Repository configs and trailing CLI paths are caller-controlled; keep Magento out of their analysis paths too.

In either mode:

- `level` still only controls generated configs. `level_override` overrides the selected config through the CLI; valid values are `0`–`10` or `max`, checked before installation.
- `args` supplies whitespace-separated arguments appended after all action flags. Shell quotes, expansion and command substitution are not interpreted.
- `baseline` includes an existing baseline in generated configs only. It is absolute or relative to the config discovery root. For a repository config, include the baseline in that config instead.
- `configuration` and `log_file` outputs expose the executed config and PHPStan stdout, including on an analysis failure. PHPStan stdout goes to both the console and the log; headers, version information and analyser stderr go only to stderr, preserving parseable JSON/checkstyle logs. Logs and generated configs live outside the checkout. Validation or installation failures can occur before a config output exists.

Use a step `id` and `if: always()` on subsequent evidence steps to inspect outputs after a failure. `error_format` still defaults to PHPStan's table output; use `github` for annotations.

Non-default `path` values that are ignored and a `baseline` ignored by a repository config emit warnings. A missing baseline used by a generated config emits an error and fails. Constraints containing control characters are rejected. The action supports legacy PHP 7.4 and uses `shasum -a 256` if `sha256sum` is unavailable.

Run the independent offline regression job's checks with `bash _test/phpstan-expected/offline.sh` (Bash and PHP required). Its frozen config/argument expectations live outside the action package.

The internal workflow deliberately runs exactly one failing analysis with `error_format: github` to verify its annotation. Other negative checks capture their diagnostics and assert them quietly, so passing assertions do not emit additional annotations.
