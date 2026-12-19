# "Get Magento Version" Action

A Github Action that computes an installed Magento version.

## Inputs

See the [action.yml](./action.yml)

## Usage

<!-- x-release-please-start-version -->
```yml
name: Get Magento Version

on:
  push:
    branches:
    - main
  pull_request:
    branches:
    - main

jobs:
  version:
    runs-on: ubuntu-latest
    name: A job to compute an installed Magento version.
    steps:
      - uses: actions/checkout@v6
      - uses: graycoreio/github-actions-magento2/get-magento-version@v10.0.0
        id: get-magento-version
      - run: echo version ${{ steps.get-magento-version.outputs.version }}
        shell: bash
```
<!-- x-release-please-end -->
