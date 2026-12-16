# Static Check

Check an extension without installing Magento or Composer dependencies. The caller must set up PHP 8.0+ CLI (with SimpleXML for metadata) and Composer first. Ubuntu runners are tested; Bash, find and xargs with -r/-P support must be available. Worker count uses nproc, then getconf, then four workers.

| Input | Default | Description |
| --- | --- | --- |
| `path` | `.` | Extension directory; relative paths resolve from the workspace. |
| `checks` | `validate,metadata,lint` | Comma-separated checks; surrounding whitespace is accepted. Empty entries are skipped and duplicate names run once; unknown names or an entirely empty selection fail. |
| `composer_validate_args` | `--no-check-lock` | Whitespace-separated Composer validation arguments; quotes and shell expressions are not evaluated. |

| Output | Description |
| --- | --- |
| `log_file` | Absolute runner-local path to complete output, available even when a check fails. |

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: shivammathur/setup-php@v2
    with:
      php-version: '8.3'
      tools: composer:v2
  - uses: graycoreio/github-actions-magento2/static-check@main
    with:
      path: .
```

`validate` runs `composer validate --no-check-lock` by default, with scripts and plugins disabled. Composer's nonzero exit codes fail the check and emit a workspace-relative `composer.json` error annotation. Validation warnings fail only when `--strict` is supplied. Override the arguments to change validation policy, for example `--no-check-lock --no-check-publish`.

`metadata` reads Composer's type and discovers `etc/module.xml` files up to five levels deep, excluding `Test`, `Tests`, dot directories (including `.git`), `vendor`, `node_modules` and `_ghamagento`. Every declared module must have a matching registration somewhere in the package. Registrar calls support imported aliases, literal types such as `'module'`, and named arguments. Decided registrations for themes, libraries, languages and setup components do not count as modules. For an unknown registrar class, nonliteral type/name arguments, or an instance `->register()` call, matching falls back to exact literals from that undecided call’s arguments only. Plain strings, heredoc and nowdoc literals are accepted; comments, interpolated strings, unrelated assignments and name prefixes do not count. A file without a register call supplies no fallback. Importing another class as `ComponentRegistrar` disables both the default alias and fallback for calls through that shadowed name. Package PHP is never executed. Multiple module declarations and registrations are supported; additional registrations are allowed. Themes and libraries may have no module declaration. A `magento2-module` package must declare at least one module. Invalid XML declarations produce file/line annotations and fail the check; remaining declarations are still checked.

`lint` checks every `.php` and `.phtml` file, excluding dot directories (including `.git`) and directories named `vendor`, `node_modules` or `_ghamagento` at any depth. This also excludes the Magento project created by setup-magento extension mode when checking the workspace root. GNU xargs batches up to 50 files per helper and uses the detected CPU count for parallel workers; each file runs `php -n -d short_open_tag=0 -d display_errors=1 -l`, independently of php.ini, allowing XML prologs in PHTML templates. Every failing file receives a GitHub error annotation whose path is relative to `GITHUB_WORKSPACE` and whose line is the last reported error line. PHP crashes and non-syntax failures are identified as check errors; remaining files still run. File names with spaces are supported; symlink directories are not traversed.

Each selected check prints `validate: PASS`, `metadata: PASS`, `lint: PASS` (or `FAIL`). All selected checks run before the action fails if any check failed. No dependencies are installed and no package PHP code is loaded.
