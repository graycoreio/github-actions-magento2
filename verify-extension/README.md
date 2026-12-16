# Verify Extension

Proves that Composer installed the staged checkout, that its files match the original checkout, and that each discovered Magento module registers at its installed directory. No database or Magento installation command is needed.

Requires PHP 8.1 or newer with SimpleXML, Composer 2 available on PATH (PHAR or distribution autoloader), and an installation prepared with `require-extension` and `stage: 'true'`. Pass the require-extension `staging_path` output explicitly to verification. Keep the staging copy available until verification finishes. It must be separate from the checkout, Magento root, and vendor directory, and must be under RUNNER_TEMP when that variable is set. A cached vendor tree from a different staging location fails provenance verification.

```yaml
- uses: graycoreio/github-actions-magento2/require-extension@main
  id: required
  with:
    path: _ghamagento
    stage: 'true'
- run: composer install
  working-directory: _ghamagento
- uses: graycoreio/github-actions-magento2/verify-extension@main
  id: verified
  with:
    path: _ghamagento
    staging_path: ${{ steps.required.outputs.staging_path }}
```

| Input | Default | Description |
| --- | --- | --- |
| `path` | required | Magento root directory |
| `staging_path` | required | Staging directory returned by require-extension |
| `extension_path` | `.` | Extension directory relative to the workspace |

| Output | Description |
| --- | --- |
| `package_path` | Absolute installed package directory |
| `module_name` | Comma-separated registered module names, or empty for a package without modules |

Outputs are written only after every check succeeds. Success logs include `File trees match (VCS/export-ignore exclusions applied).`, each module's registration path, and `Verified <package> at <path>`.

The proof checks `vendor/composer/installed.json` (or the configured Composer vendor directory), requires a non-symlinked copy under vendor and a path-dist URL resolving to the staging directory, then compares file contents and symlink targets against the original checkout. VCS entries, source vendor directories, and the nested Magento project are excluded. Git `export-ignore` entries must be absent from the installed copy. Symlinks follow Composer mirroring rules: absolute links, links outside the checkout, broken links, links into VCS directories, and links to non-empty directories are omitted; export-ignore is evaluated against the resolved target. File modes and empty directories are not compared. Composer `archive.exclude` entries are still compared, including files under `Test/`.

Tree comparison and Magento autoloading run in separate PHP processes with piped output. Registration results use a temporary JSON file, so module output cannot corrupt them. Module discovery checks the sibling `etc/module.xml` of each `registration.php` listed in the package's Composer `autoload.files`. When `autoload.files` is absent, it falls back to walking for `etc/module.xml`, excluding VCS, vendor, and `Test` fixture directories. Every discovered module is checked through Magento's ComponentRegistrar.

Run `bash verify-extension/test.sh` for offline tests of mirroring rules and module discovery. The internal workflow also verifies registration against a real Magento project.
