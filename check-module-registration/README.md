# Check Module Registration

A GitHub Action that checks each `registration.php` registers the module name declared in `etc/module.xml` at the registered module path.

The caller is responsible for checkout and PHP 8.x setup with the SimpleXML extension. Magento and Composer dependencies are not required. The action executes each `registration.php` using a stub of `Magento\Framework\Component\ComponentRegistrar`.

The extension directory is searched recursively, supporting packages containing multiple modules. Directories named `vendor`, `node_modules`, `_ghamagento`, and dot-directories are excluded. Symlinked directories are not followed.

Only module registrations are validated; files registering only themes, libraries, languages, or setup components are counted as skipped. A mismatched name, missing or invalid `etc/module.xml`, an unregistered module directory containing `etc/module.xml`, a registration recording no calls, or an error running a registration fails the check. An early `exit` or fatal error also fails. On success, the action prints the number of registration files checked and any skipped non-module files. An empty directory passes with `Checked 0 registration.php file(s)`.

Test-fixture `etc/module.xml` files without a `registration.php` (for example under `Test/Integration/_files`) are also reported.

## Inputs

| Input | Required | Default | Description |
| ----- | -------- | ------- | ----------- |
| `path` | No | `.` | The extension root directory to check recursively. |

## Usage

<!-- x-release-please-start-version -->
```yml
name: Check Module Registration

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  check-module-registration:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.3'
          extensions: simplexml
          coverage: none
      - uses: graycoreio/github-actions-magento2/check-module-registration@v9.5.0
        with:
          path: .
```
<!-- x-release-please-end -->
