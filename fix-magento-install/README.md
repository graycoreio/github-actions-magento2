# Fix Magento

A Github Action that fixes Magento before `composer install`. 

> You probably only need this action if you're working on a Magento extension. However, if you're working on a Magento store and your CI pipeline breaks, this is probably a good first place to look for corrective measures to take.

## Ignored advisories

Composer 2.9+ will not install a package that has a security advisory. Some Magento versions require packages that have no patched release, so this action tells Composer to install them anyway. The list is in [advisories.json](./advisories.json).

`composer audit` still reports them.

## Inputs

See the [action.yml](./action.yml)

## Usage

<!-- x-release-please-start-version -->
```yml
name: Fix Magento Install

on:
  push:
    branches:
    - main
  pull_request:
    branches:
    - main

jobs:
  fix:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v6
    - uses: graycoreio/github-actions-magento2/fix-magento-install@v10.0.0
      with:
        magento_directory: path/to/magento
```
<!-- x-release-please-end -->
