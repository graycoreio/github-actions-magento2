# Configure Static Content

A GitHub Action that seeds `app/etc/config.php` for static content deployment without a database.

The caller is responsible for checkout, PHP with SimpleXML, Composer dependencies, and enabling modules (for example with `setup-di-compile`). The action adds default website, group and store scopes and registered themes only when those sections are missing or empty. It preserves other configuration and replaces the file atomically while retaining its permissions. Invalid section values are treated as missing. Non-empty sections already present, even partial ones, are kept as they are.

If `app/etc/env.php` contains either `db` or `install`, the action leaves `config.php` untouched. It logs whether it skipped configuration, kept existing sections, or seeded missing ones.

The helper runs with the runner's PHP and has no `container_id` input.

## Inputs

| Input | Required | Default | Description |
| ----- | -------- | ------- | ----------- |
| `path` | No | `.` | Path to the Magento root directory. |

## Usage

After preparing the Magento build and enabling its modules, configure static content and deploy with `run-magento-command`. Use a serial deploy so LESS failures fail the step; parallel deployment can return success when a theme fails.

<!-- x-release-please-start-version -->
```yaml
name: Static Content

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  static-content:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: graycoreio/github-actions-magento2/setup-magento@v9.5.0
        id: magento
        with:
          mode: extension
          php-version: '8.4'
          tools: composer:v2
      - name: Install the extension
        working-directory: ${{ steps.magento.outputs.path }}
        env:
          COMPOSER_MIRROR_PATH_REPOS: 1
        run: |
          composer config repositories.local path ..
          package_name="$(php -r 'echo json_decode(file_get_contents("../composer.json"), true)["name"];')"
          composer require "$package_name:@dev" --no-update
          composer install --no-interaction
      - uses: graycoreio/github-actions-magento2/setup-di-compile@v9.5.0
        with:
          path: ${{ steps.magento.outputs.path }}
      - uses: graycoreio/github-actions-magento2/configure-static-content@v9.5.0
        with:
          path: ${{ steps.magento.outputs.path }}
      - uses: graycoreio/github-actions-magento2/run-magento-command@v9.5.0
        with:
          path: ${{ steps.magento.outputs.path }}
          command: setup:static-content:deploy -f --area frontend --theme Magento/luma en_US
```
<!-- x-release-please-end -->
