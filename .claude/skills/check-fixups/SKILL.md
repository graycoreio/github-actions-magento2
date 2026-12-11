---
name: check-fixups
description: Check whether the advisory ignores in fix-magento-install/advisories.json can be removed, by testing each ignored PKSA id against Packagist and the currently-supported Magento and Mage-OS versions. Use when the user asks if a fix-magento-install line/fixup can be removed, wants to clean up fix-magento-install, or mentions "check fixups".
---

Report which entries in `fix-magento-install/advisories.json` are still needed.

## 1. Run the check

Needs `composer` 2.9+, `curl`, `jq` and `node` on PATH, and network access:

```
bash .claude/skills/check-fixups/check.sh
```

For every ignored advisory it prints one row per currently-supported version (`supported-version`, kind `currently-supported`, project `ecosystem`):

- `patched: X` — Composer resolves that version's constraint to `X` with nothing ignored. The ignore is not needed for it.
- `STILL BLOCKED` — Composer refuses the constraint and names this advisory. The ignore is needed.
- `not required by ...` — the product metapackage does not require the package directly. The script does not follow transitive requirements (e.g. `mage-os/product-minimal-edition`), so it never counts this row as blocked.

The second column says whether the entry's `magento` / `mage-os` range makes the action ignore the advisory for that version. An arrow marks a disagreement:

- `RANGE MISSES THIS VERSION` — blocked but not ignored. Installs of that version fail; widen the range.
- `range can exclude this version` — ignored but no longer needed; narrow the range.

`=> removable` means no supported version is still blocked.

## 2. Confirm before removing

A `removable` verdict with `not required by` rows is not proof. For those versions, check the real resolution with the entry deleted:

```
composer create-project --repository-url=<repository> <project>:<version> /tmp/fixup-check --no-install
cd /tmp/fixup-check && composer update --no-install --dry-run
```

`<repository>` is `https://mirror.mage-os.org/` for Magento and `https://repo.mage-os.org/` for Mage-OS.

## 3. Act on the result

- Removable: delete the entry from `advisories.json`.
- Blocked for fewer versions than the entry's `magento` / `mage-os` ranges cover: narrow the ranges instead of deleting the entry.
- Nothing changed: say so and stop.

Ranges only name released versions. Leave the upper bound off until the first release that no longer needs the entry ships.

The Monolog and Dotmailer fixups in `action.yml` are not advisory ignores and are not checked. They can go once their Magento version (2.4.4, 2.4.0) is no longer something this repo supports testing against; ask before removing them.

`_internal-setup-magento.yaml` runs `./fix-magento-install` from the branch, so its `setup-magento-store` jobs are the CI proof for any removal.
