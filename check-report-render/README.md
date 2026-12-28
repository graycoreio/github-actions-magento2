# Check Report Render

A Github Action that downloads [Check Report Record](../check-report-record/README.md) artifacts and writes a matrix table to the run summary.

The caller provides Node.js 24 on PATH and runs this action in a final job with `needs` and `if: always()`. No checkout or npm install is needed to use it.

## Inputs

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `fail_on` | No | `failure,blocked,cancelled` | Comma-separated outcomes or statuses that fail the report. An empty value disables status-based failures. |
| `expected` | No | empty | Optional non-negative integer row count; fewer uploaded rows always fail. Surrounding whitespace is ignored. Extra rows are allowed. |

## Outputs

| Output | Description |
| --- | --- |
| `result` | `passed` or `failed`; exceptions return `failed`. |
| `rows` | Number of received matrix rows; exceptions return `0`. |

All `check-report-*` artifacts in the current workflow run are aggregated. Matrix labels must be unique: duplicate labels replace each other during recording. Set `expected` to the number of matrix rows to detect missing uploads, including those lost to cancellation or duplicate labels. The count cannot identify which labels are absent.

Columns merge the execution positions of checks across rows, preserving consistent relative order. Conflicting orders use position and first appearance to break ties. Missing real checks display as skipped; rendering never infers blocked status for unrecorded checks. The synthetic `(job)` column displays as “job status”, always comes last, and has empty cells where no synthetic check was recorded. Labels sort numerically, so PHP 8.9 appears before PHP 8.10. Labels and check ids are escaped for Markdown.

`fail_on` accepts `passed`, `failed`, `warning`, `skipped`, `blocked`, `cancelled`, and the aliases `failure` (failed) and `success` (passed). The default fails on failed, blocked, or cancelled cells. An empty `fail_on` disables status-based failures. No uploaded results always fails with “No results were found”; a successful download matching zero artifacts follows this path. Actual download failures report a distinct download error. Fewer than `expected` rows fails even with an empty `fail_on`, and a report failing only for missing rows names that count in its heading. Invalid JSON, stored statuses, or render inputs fail with `result=failed` and `rows=0`.

## Usage

This example runs two matrix cells and collects their check outcomes. Replace the check commands with your project's commands and provide their required tools in the caller.

<!-- x-release-please-start-version -->
```yaml
jobs:
  checks:
    strategy:
      fail-fast: false
      matrix:
        php: ['8.3', '8.4']
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v6
        with:
          node-version: 24
      - uses: shivammathur/setup-php@v2
        with:
          php-version: ${{ matrix.php }}
          tools: composer
      - id: install
        run: composer install --no-interaction --prefer-dist
      - id: validate
        run: composer validate
      - id: unit
        run: vendor/bin/phpunit
      - uses: graycoreio/github-actions-magento2/check-report-record@v9.5.0
        if: always()
        with:
          label: checks / PHP ${{ matrix.php }}
          steps: ${{ toJSON(steps) }}
          checks: install,validate,unit

  report:
    needs: checks
    if: always()
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-node@v6
        with:
          node-version: 24
      - uses: graycoreio/github-actions-magento2/check-report-render@v9.5.0
        with:
          expected: '2'
```
<!-- x-release-please-end -->

Run `npm test` in this folder for the Jest specs.
