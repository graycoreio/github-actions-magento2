# Require Extension

Internal action used by [check-extension](../.github/workflows/check-extension.yaml). Its interface may change without notice; don't call it from other repositories.

It requires the extension checkout into the Magento project created by [setup-magento](../setup-magento/README.md) through a Composer path repository, and stops before `composer install`.

## Why it exists

Mage-OS ships some Mage-OS maintained extensions in the platform itself. For example, Mago requires `mage-os/module-ai-base:^1.0`. When CI tests `module-ai-base` from its own repository, Composer sees the checkout as `dev-<branch>`, which doesn't satisfy `^1.0`, so the project can't resolve.

When the project already requires the extension, this action labels the checkout as the version the project locks. The constraint is satisfied and the checkout replaces the published package. Extensions the platform doesn't already require are added as a plain path repository.

```mermaid
flowchart TD
    A[setup-magento] --> B[composer update --no-install]
    B --> C{Extension in composer.lock?}
    C -- No --> D[Path repository as dev-branch]
    C -- Yes --> E[Path repository labelled as the locked version]
    D --> F[composer require extension:@dev --no-install]
    E --> F
    F --> G[check-extension runs composer install]
```

## Why it's internal

Labelling the checkout as the locked version hides the checkout's real version from Composer. That's fine inside `check-extension`, where the goal is to test the checkout in place of the published package. Outside it, the same trick could install a checkout that doesn't satisfy what the platform needs without Composer reporting it.
