# Require Extension

Internal action used by [check-extension](../.github/workflows/check-extension.yaml). Its interface may change without notice; don't call it from other repositories.

## Purpose

Mage-OS already requires some of the extensions Mage-OS maintains. CI for one of those extensions has to test the checkout in place of the copy Mage-OS already pulls in.

For example, Mage-OS requires Mago, and Mago requires `mage-os/module-ai-base:^1.0`. In `module-ai-base`'s own CI, Composer sees the checkout as `dev-<branch>`, which doesn't satisfy `^1.0`. This action labels the checkout as the version Mage-OS locks, so the constraint holds and the checkout replaces the published package.

```mermaid
flowchart LR
    MO[mage-os/project-community-edition] --> MAGO[Mago]
    MAGO -- "requires ^1.0" --> AIB{{mage-os/module-ai-base}}

    subgraph without [Plain path repository]
        C1[module-ai-base checkout<br/>dev-branch] -. "doesn't satisfy ^1.0" .-x AIB
    end

    subgraph with [require-extension]
        C2[module-ai-base checkout<br/>labelled as locked 1.x] -- "satisfies ^1.0,<br/>replaces published package" --> AIB
    end
```

Extensions Mage-OS doesn't already require are added as a plain path repository. The action stops before `composer install`.
