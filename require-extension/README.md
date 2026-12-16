# Require Extension

Internal action for [check-extension](../.github/workflows/check-extension.yaml). Don't use it from other repositories.

Requires an extension checkout into a Magento project through a Composer path repository. Stops before `composer install`.

For most extensions this does nothing special: it's a plain path repository and `composer require <package>:@dev`. It only matters for the two cases below.

## Extensions already required by Mage-OS

Mage-OS requires some Mage-OS extensions, e.g. `mage-os/module-ai-base` through Mago.

```mermaid
flowchart TD
    P[mage-os/project-community-edition 4.1.0] --> PR[mage-os/product-community-edition 4.1.0]
    PR --> MAGO[mago-assistant/magento2-mago 1.1.0]
    MAGO -- "^1.0" --> AIB[mage-os/module-ai-base]
    CO[module-ai-base checkout<br/>dev-branch] -. "fails ^1.0" .-> AIB
```

A path repository gives the checkout the version `dev-<branch>`, which fails `^1.0`. When the project already locks the extension, this action gives the checkout the locked version instead.

No extra input is needed; the action detects the locked version:

```yaml
- uses: graycoreio/github-actions-magento2/require-extension@main
  with:
    path: ${{ steps.setup-magento.outputs.path }}
    composer_auth: ${{ secrets.composer_auth }}
```

## Dependencies the platform pins lower

If your package requires a higher version of a dependency than the platform allows, pass an [inline alias](https://getcomposer.org/doc/articles/aliases.md#require-inline-alias) in `extra_requirements`. The aliased version must satisfy the platform's constraint.

```mermaid
flowchart TD
    PR[mage-os/product-community-edition 4.1.0] -- "^7.4" --> M{{symfony/mailer}}
    CO[extension checkout] -- "^8" --> M

    M --> N["no extra_requirements<br/>fails"]
    M --> W["symfony/mailer:8.0.0 as 7.3.0<br/>fails ^7.4"]
    M --> R["symfony/mailer:8.0.0 as 7.4.0<br/>passes"]
```

```yaml
- uses: graycoreio/github-actions-magento2/require-extension@main
  with:
    path: ${{ steps.setup-magento.outputs.path }}
    composer_auth: ${{ secrets.composer_auth }}
    extra_requirements: |
      symfony/mailer:8.0.0 as 7.4.0
```

## Isolated staging (opt-in)

Set `stage: 'true'` to copy the checkout into `RUNNER_TEMP/<package>-<hash>` before requiring it. The hash includes the package name and resolved checkout path. The default is `'false'`, preserving the existing repository configuration and `package_name` output.

Staging requires rsync and Composer 2 on PATH (PHAR or distribution autoloader). PHP 7.4+ is sufficient for staging; [verify-extension](../verify-extension/README.md) separately requires PHP 8.1+. VCS entries, source vendor directories (including a configured vendor directory), and a Magento project nested inside the checkout are excluded. Repeated calls refresh the same staging directory and remove stale files.

The repository is added first, accepts only this package, and copies files instead of symlinking the package directory. A locked platform version takes precedence over a manifest version. Otherwise Composer guesses the checkout version from Git, preferring its primary version (`pretty_version`) so the primary package's branch alias applies even on a feature branch; without Git metadata the fallback is `dev-checkout`. For a clean Git work tree, the repository options use its HEAD commit as the checkout identity. For a dirty checkout or a source without Git metadata they use a hash of the staged files, so Composer refreshes a cached installed copy when the contents change. `extra_requirements`, `composer_auth`, and `composer require --no-install -W` retain their existing behavior. Installation remains a separate caller step.

```yaml
- uses: graycoreio/github-actions-magento2/require-extension@main
  id: required
  with:
    path: _ghamagento
    extension_path: .
    stage: 'true'
- run: composer install
  working-directory: _ghamagento
- uses: graycoreio/github-actions-magento2/verify-extension@main
  with:
    path: _ghamagento
    staging_path: ${{ steps.required.outputs.staging_path }}
```

When staging is enabled, output `staging_path` is its absolute path; otherwise it is empty. The existing `package_name` output is unchanged.

Keep the staging copy until verification completes, in the same runner job. Do not share RUNNER_TEMP or change the checkout path between these steps.

## Local regression tests

Run `bash require-extension/test.sh` with PHP 7.4+, Composer 2, Git, jq, and rsync. Tests execute the action's shell commands against offline Composer repositories in temporary directories, asserting the commands' documented default behavior and content-based refresh of an existing vendor copy. These shell tests do not execute GitHub's step conditions; the internal workflow separately calls the composite without `stage` in locked and unlocked cases.
