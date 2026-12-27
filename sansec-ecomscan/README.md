# Sansec eComscan Security Scan Action

A Github Action that runs the [Sansec eComscan](https://sansec.io/ecomscan) security scanner.

## Inputs

See the [action.yml](./action.yml)

## Usage

The caller is responsible for checking out the repository before calling this action. A valid Sansec license key must be passed via the `license` input.

The `path` input should point to the root of the Magento installation — the directory that contains `app/`, `vendor/`, etc. It defaults to `.` (the current working directory).

<!-- x-release-please-start-version -->
```yml
name: Sansec eComscan Security Scan

on:
  push:
  pull_request_target:
  workflow_dispatch:

jobs:
  run-ecomscan:
    runs-on: ubuntu-latest
    permissions:
      contents: read

    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false

      - uses: graycoreio/github-actions-magento2/sansec-ecomscan@v10.0.0
        with:
          license: ${{ secrets.SANSEC_LICENSE_KEY }}
```
<!-- x-release-please-end -->

The scanner is downloaded to `$RUNNER_TEMP`, so it never lands in the directory being scanned.

### Scanning a pull request's changes

Under `pull_request_target`, `actions/checkout` checks out the base branch by default. To scan the pull request's own files instead, check them out into a subdirectory, remove symlinks, and point `path` at it:

<!-- x-release-please-start-version -->
```yml
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          path: source
          persist-credentials: false
          allow-unsafe-pr-checkout: true

      - run: find source -type l -delete

      - uses: graycoreio/github-actions-magento2/sansec-ecomscan@v10.0.0
        with:
          license: ${{ secrets.SANSEC_LICENSE_KEY }}
          path: source
```
<!-- x-release-please-end -->
