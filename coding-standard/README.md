# Magento 2 Coding Standard Action

A Github Action that runs the Magento Coding Standard.

> [!WARNING]
> This action is only compatible with Magento v2.4.4+.

## Inputs

See the [action.yml](./action.yml)

| Input | Default | Description |
| --- | --- | --- |
| `path` | `'.'` | Directory containing the code to check. |
| `version` | Latest | Magento coding standard version to install if needed. |
| `severity` | PHPCS default (`5`) | Minimum severity to display. |
| `warning_severity` | Inherits severity | Minimum warning severity to display. |
| `error_severity` | Inherits severity | Minimum error severity to display. |
| `ignore_warnings` | `'false'` | Do not fail on warnings when set to `'true'`. |
| `composer_auth` | `''` | Composer auth.json contents as a JSON string. |
| `changed_files_only` | `'false'` | Restrict PHPCS to added, copied, modified or renamed `.php` and `.phtml` files under `path`. Deleted files are omitted. |
| `base_ref` | `''` | Optional Git ref name or hex SHA overriding event detection; compares `base_ref..HEAD`. Only used with `changed_files_only: 'true'`. |

## Usage

The caller is responsible for checking out the repository and setting up PHP before calling this action.

<!-- x-release-please-start-version -->
```yml
name: Coding Standard

on:
  push:
    branches:
    - main
  pull_request:
    branches:
    - main

jobs:
  coding-standard:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v6

    - uses: shivammathur/setup-php@v2
      with:
        php-version: '8.3'
        tools: composer:v2
        coverage: none

    - uses: graycoreio/github-actions-magento2/coding-standard@v9.5.0
      with:
        path: app/code # Optional, defaults to .
        version: 25 # Optional, will use the latest if omitted.
        severity: 8 # Optional, will use phpcs default of 5 if not specified.
        warning_severity: 4 # Optional, will use severity value if not specified.
        error_severity: 7 # Optional, will use severity value if not specified.
```
<!-- x-release-please-end -->

## Check changed files only

```yml
- uses: actions/checkout@v7
- uses: shivammathur/setup-php@v2
  with:
    php-version: '8.3'
    tools: composer:v2
- uses: graycoreio/github-actions-magento2/coding-standard@main
  with:
    path: app/code
    changed_files_only: 'true'
```

Pull requests compare the PR base SHA to `HEAD` using a merge-base diff
(`base...HEAD`). A default shallow `pull_request` merge checkout works without
`fetch-depth: 0`, including PRs from forks: the action reads parents from the
commit object even when Git's history walk stops at a shallow boundary. If
there are exactly two parents and the first equals the PR base SHA, it can
compare `base..HEAD` after fetching that base commit if needed. No history
deepening or branch-wide fetch is performed. When checking out the PR head
directly, use `fetch-depth: 0` when the merge-base history is unavailable.

`pull_request_target` callers must check out the PR head SHA or a merge commit
whose second parent is that SHA. With no `base_ref` override, any other
checkout (including the default base branch, even if it has advanced) produces
a warning and checks all files. This action uses the caller's checkout and
does not check out PR code itself.

Pushes compare `before..HEAD`; `merge_group` compares `base_sha..HEAD`.
`base_ref` overrides event detection with a two-dot comparison. It accepts a
Git ref name or a 7–40 character hexadecimal SHA; colons, whitespace, leading
dashes and invalid ref names are rejected with a warning and a full check.
Revision expressions such as `HEAD~1` are not accepted; resolve them to a SHA
before passing `base_ref`.

Missing base commits are fetched from `origin`, with `--depth=1` only in a
shallow repository. The fetched commit is resolved through `FETCH_HEAD`.
Fetching needs the checkout credentials: with `persist-credentials: false`
on private repositories, a failed fetch falls back to all files. Fetches
disable terminal prompts. Missing commits/merge bases, new-branch pushes
with all-zero `before` values and unsupported events check all files, with
an explanation (and a warning when a diff could not be established).

Selected files are printed and passed directly to PHPCS using the project's
ruleset. Explicit files bypass its `<file>` scope: a changed file outside
`<file>src</file>` is still checked. In PHPCS 3.x, the ruleset's
`<arg name="extensions" value="php"/>` still filters explicit files, so it
skips a selected `.phtml` file unless that extension is included.

Ordinary `<exclude-pattern>` entries apply, but PHPCS 3.x does not apply
`<exclude-pattern type="relative">` to explicitly passed files. Use ordinary
patterns or the default full-directory mode when relative exclusions or
ruleset `<file>` scope are required.

When no PHP/PHTML files changed under `path`, PHPCS is skipped successfully.
Only the exact string `'true'` enables the mode; unset or `'false'` keeps the
existing full-directory check. A non-empty `base_ref` in that mode produces
a notice that the override is ignored.

With changed-file mode off, a discovered ruleset receives no explicit target,
so its `<file>` entries continue to control the scope. Full-check fallbacks
preserve that behavior too.
