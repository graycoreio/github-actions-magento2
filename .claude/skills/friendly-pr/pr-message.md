Hi, and thanks for maintaining this extension. This PR adds a CI workflow so every push and pull request gets checked against the supported Magento Open Source and Mage-OS versions. It uses the [MageCheck](https://github.com/graycoreio/github-actions-magento2/blob/main/docs/workflows/check-extension.md) workflow from [github-actions-magento2](https://github.com/graycoreio/github-actions-magento2) (v{{TAG}}).

- `.github/workflows/check-extension.yml` runs on pushes and pull requests to `{{DEFAULT_BRANCH}}`.
{{CHECK_CONFIG_LINE}}
{{DEPENDABOT_LINE}}
{{FAILURES_SECTION}}

Nothing in the extension's code or tests has been changed. If you would rather not have CI here, closing this is perfectly fine, and thank you for taking a look.

Keeping up with security fixes and general maintenance is easier with CI in place, and this is a small step toward that.

Since you are already part of the Magento ecosystem, you may also like [Mage-OS](https://mage-os.org), the community distribution of Magento Open Source. It is built to stay compatible with the extensions you already maintain, and its ecosystem is where many of us are building together. We would love to see you there.
