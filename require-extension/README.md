# Require Extension

Internal action used by [check-extension](../.github/workflows/check-extension.yaml). Not intended for external use; its interface may change without notice.

Requires the extension checkout into the Magento project created by [setup-magento](../setup-magento/README.md), through a Composer path repository, and stops before `composer install`. When the project already requires the extension (e.g. Mage-OS requires `mage-os/module-ai-base`), the checkout is installed as the version the project locks.
