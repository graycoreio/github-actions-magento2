# Require Extension

Requires an extension checkout into a Magento project created by [setup-magento](../setup-magento/README.md), through a Composer path repository. Stops before `composer install`.

When the Magento project already requires the extension (e.g. Mage-OS requires `mage-os/module-ai-base`), the checkout is installed as the version the project locks.

## Inputs

See [action.yml](./action.yml).

## Example

```yaml
- uses: graycoreio/github-actions-magento2/require-extension@main
  with:
    path: ${{ steps.setup-magento.outputs.path }}
    composer_auth: ${{ secrets.composer_auth }}
```

Use [inline aliases](https://getcomposer.org/doc/articles/aliases.md#require-inline-alias) to test against a dependency the platform pins lower:

```yaml
- uses: graycoreio/github-actions-magento2/require-extension@main
  with:
    path: ${{ steps.setup-magento.outputs.path }}
    extra_requirements: |
      symfony/mailer:8.0.0 as 7.3.0
```
