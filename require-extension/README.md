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

## Transitive dependencies above the platform's constraint

The checkout's own requirements resolve normally, and locked packages can move (`composer require -W`). But when the checkout needs a dependency above what the platform allows, nothing resolves without `extra_requirements`.

```mermaid
flowchart TD
    PR[mage-os/product-community-edition 4.1.0] -- "^7.4" --> M{{symfony/mailer}}
    CO[extension checkout] -- "^8" --> M

    M --> N["No extra_requirements<br/>no version satisfies both ^7.4 and ^8"]
    M --> W["symfony/mailer:8.0.0 as 7.3.0<br/>7.3.0 fails ^7.4"]
    M --> R["symfony/mailer:8.0.0 as 7.4.0<br/>8.0.0 satisfies ^8, 7.4.0 satisfies ^7.4"]

    style N fill:#fdd,stroke:#c00
    style W fill:#fdd,stroke:#c00
    style R fill:#dfd,stroke:#090
```

The [inline alias](https://getcomposer.org/doc/articles/aliases.md#require-inline-alias) installs the left version and shows the right one to the rest of the tree. The right version must satisfy the platform's constraint.
