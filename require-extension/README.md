# Require Extension

Internal action used by [check-extension](../.github/workflows/check-extension.yaml). Its interface may change without notice; don't call it from other repositories.

## Purpose

Some Mage-OS maintained extensions are already in the Mage-OS dependency tree. When CI tests one of them, its checkout has to satisfy the constraint the tree already puts on it.

```mermaid
flowchart TD
    P[mage-os/project-community-edition 4.1.0] --> PR[mage-os/product-community-edition 4.1.0]
    PR --> MAGO[mago-assistant/magento2-mago 1.1.0]
    MAGO -- "^1.0" --> AIB[mage-os/module-ai-base]
    CO[module-ai-base checkout<br/>dev-branch] -. "fails ^1.0" .-> AIB
```

A plain path repository offers the checkout as `dev-<branch>`, which doesn't satisfy `^1.0`, so the project can't resolve. This action labels the checkout as the version the project locks, so the checkout satisfies the constraint and replaces the published package.

Extensions not already in the tree are added as a plain path repository. The action stops before `composer install`.
