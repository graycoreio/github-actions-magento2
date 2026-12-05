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
