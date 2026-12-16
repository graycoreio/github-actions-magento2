#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_ROOT=$(mktemp -d)
trap 'rm -rf "$TEST_ROOT"' EXIT
TEST_ROOT=$(cd "$TEST_ROOT" && pwd -P)
export RUNNER_TEMP="$TEST_ROOT/runner"
export COMPOSER_HOME="$TEST_ROOT/composer-home" COMPOSER_DISABLE_NETWORK=1
SOURCE="$TEST_ROOT/source"
PROJECT="$TEST_ROOT/project"
STAGING="$RUNNER_TEMP/staging"
mkdir -p "$SOURCE/Test" "$SOURCE/.git" "$PROJECT"
printf '{"name":"acme/demo","version":"1.0.0"}\n' > "$SOURCE/composer.json"
printf 'content\n' > "$SOURCE/file.txt"
printf 'test content\n' > "$SOURCE/Test/check.txt"
printf 'ignored\n' > "$SOURCE/ignored.txt"
printf '/ignored.txt export-ignore\n/internal-link export-ignore\n' > "$SOURCE/.gitattributes"
printf 'vcs\n' > "$SOURCE/.git/internal"
printf 'external\n' > "$TEST_ROOT/outside"
ln -s file.txt "$SOURCE/internal-link"
ln -s "$SOURCE/file.txt" "$SOURCE/absolute-internal-link"
ln -s Test "$SOURCE/directory-link"
ln -s "$TEST_ROOT/outside" "$SOURCE/external-link"
ln -s .git/internal "$SOURCE/vcs-link"
ln -s ignored.txt "$SOURCE/ignored-link"
ln -s absent "$SOURCE/broken-link"
mkdir -p "$STAGING"
rsync -a --exclude=.git "$SOURCE/" "$STAGING/"
jq -n --arg source "$STAGING" '{name:"acme/project",require:{"acme/demo":"1.0.0"},repositories:[{type:"path",url:$source,options:{symlink:false}},{"packagist.org":false}],config:{"allow-plugins":false}}' > "$PROJECT/composer.json"
(cd "$PROJECT"; composer install --no-interaction --no-progress)
INSTALLED="$PROJECT/vendor/acme/demo"
PASS=0
FAIL=0
assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$expected" == "$actual" ]]; then
    echo "PASS: $label"
    PASS=$((PASS + 1))
  else
    echo "FAIL: $label (expected $expected, got $actual)"
    FAIL=$((FAIL + 1))
  fi
}
proof() { php "$SCRIPT_DIR/tree-proof.php" "$SOURCE" "$INSTALLED"; }
if ! proof > "$TEST_ROOT/positive.log" 2>&1; then
  cat "$TEST_ROOT/positive.log"
  exit 1
fi
cat "$TEST_ROOT/positive.log"
assert_eq 'Composer symlink rules match tree proof' true "$(grep -qF 'File trees match' "$TEST_ROOT/positive.log" && echo true)"
for path in absolute-internal-link external-link vcs-link ignored-link broken-link directory-link ignored.txt; do
  assert_eq "Composer omits $path" false "$([[ -e "$INSTALLED/$path" || -L "$INSTALLED/$path" ]] && echo true || echo false)"
done
printf 'unexpected ignored path\n' > "$INSTALLED/ignored.txt"
if proof > "$TEST_ROOT/negative.log" 2>&1; then
  assert_eq 'installed export-ignore path rejected' rejected accepted
else
  assert_eq 'installed export-ignore path diagnostic' true "$(grep -qF 'ignored.txt: only in the installed copy' "$TEST_ROOT/negative.log" && echo true)"
fi
rm "$INSTALLED/ignored.txt"
printf 'tampered test\n' > "$INSTALLED/Test/check.txt"
if proof > "$TEST_ROOT/negative.log" 2>&1; then
  assert_eq 'Test file tampering rejected' rejected accepted
else
  assert_eq 'Test file diagnostic' true "$(grep -qF 'Test/check.txt: differs' "$TEST_ROOT/negative.log" && echo true)"
fi

cp "$SOURCE/Test/check.txt" "$INSTALLED/Test/check.txt"
export GITHUB_OUTPUT="$TEST_ROOT/proof-outputs"
: > "$GITHUB_OUTPUT"
php "$SCRIPT_DIR/proof.php" "$PROJECT" "$SOURCE" "$STAGING" > "$TEST_ROOT/full-proof.log" 2>&1
assert_eq 'explicit staging path accepted' true "$(grep -qF "Verified acme/demo at $INSTALLED" "$TEST_ROOT/full-proof.log" && echo true)"
assert_eq 'installed package output' "$INSTALLED" "$(sed -n 's/^package_path=//p' "$GITHUB_OUTPUT")"
for side in "$SOURCE" "$INSTALLED"; do
  cp "$side/file.txt" "$TEST_ROOT/original-file"
  printf 'tampered tree file\n' > "$side/file.txt"
  if proof > "$TEST_ROOT/negative.log" 2>&1; then
    assert_eq "tree file tampering rejected ($side)" rejected accepted
  else
    assert_eq "tree file diagnostic ($side)" true "$(grep -qF 'file.txt: differs' "$TEST_ROOT/negative.log" && echo true)"
  fi
  cp "$TEST_ROOT/original-file" "$side/file.txt"
done
: > "$GITHUB_OUTPUT"
mkdir -p "$RUNNER_TEMP/other-staging"
if php "$SCRIPT_DIR/proof.php" "$PROJECT" "$SOURCE" "$RUNNER_TEMP/other-staging" > "$TEST_ROOT/wrong-staging.log" 2>&1; then
  assert_eq 'wrong explicit staging path rejected' rejected accepted
else
  assert_eq 'wrong staging path diagnostic' true "$(grep -qF 'installed.json path-dist URL' "$TEST_ROOT/wrong-staging.log" && echo true)"
  assert_eq 'failure leaves no outputs' '' "$(cat "$GITHUB_OUTPUT")"
fi

reject_staging() {
  local label="$1" candidate="$2" message="$3"
  : > "$GITHUB_OUTPUT"
  if php "$SCRIPT_DIR/proof.php" "$PROJECT" "$SOURCE" "$candidate" > "$TEST_ROOT/staging-negative.log" 2>&1; then
    assert_eq "$label" rejected accepted
  else
    assert_eq "$label diagnostic" true "$(grep -qF "$message" "$TEST_ROOT/staging-negative.log" && echo true)"
    assert_eq "$label leaves no outputs" '' "$(cat "$GITHUB_OUTPUT")"
  fi
}
reject_staging 'empty staging' '' "staging_path is empty; run require-extension with stage: 'true'"
for candidate in "$SOURCE" "$SOURCE/child" "$PROJECT" "$PROJECT/child" "$PROJECT/vendor" "$PROJECT/vendor/child" "$TEST_ROOT"; do
  mkdir -p "$candidate"
  reject_staging "overlapping staging $candidate" "$candidate" 'staging_path must be outside'
done
mkdir -p "$TEST_ROOT/outside-staging"
reject_staging 'outside RUNNER_TEMP' "$TEST_ROOT/outside-staging" 'staging_path must be under RUNNER_TEMP'
ln -s "$SOURCE" "$RUNNER_TEMP/source-alias"
reject_staging 'symlink to source' "$RUNNER_TEMP/source-alias" 'staging_path must be outside'
(unset RUNNER_TEMP; php "$SCRIPT_DIR/proof.php" "$PROJECT" "$SOURCE" "$STAGING") > "$TEST_ROOT/no-runner-temp.log" 2>&1
assert_eq 'RUNNER_TEMP optional when unset' true "$(grep -qF 'Verified acme/demo' "$TEST_ROOT/no-runner-temp.log" && echo true)"

PACKAGE="$TEST_ROOT/package"
VENDOR="$TEST_ROOT/vendor"
mkdir -p "$PACKAGE/etc" "$PACKAGE/unused/etc" "$VENDOR"
printf '{"name":"acme/modules","autoload":{"files":["registration.php"]}}\n' > "$PACKAGE/composer.json"
printf '<config><module name="Acme_Main"/></config>\n' > "$PACKAGE/etc/module.xml"
printf '<config><module name="Acme_Unused"/></config>\n' > "$PACKAGE/unused/etc/module.xml"
cat > "$PACKAGE/registration.php" <<'PHP'
<?php
\Magento\Framework\Component\ComponentRegistrar::register('module', 'Acme_Main', __DIR__);
echo "module output cannot corrupt JSON\n";
PHP
cat > "$VENDOR/autoload.php" <<'PHP'
<?php
namespace Magento\Framework\Component;
class ComponentRegistrar {
    const MODULE = 'module';
    private static $paths = [];
    public static function register($type, $name, $path) { self::$paths[$name] = $path; }
    public function getPath($type, $name) { return self::$paths[$name] ?? null; }
}
require dirname(__DIR__) . '/package/registration.php';
PHP
php "$SCRIPT_DIR/registration-proof.php" "$PACKAGE" "$VENDOR" magento2-module "$TEST_ROOT/result.json" > "$TEST_ROOT/registration.log" 2>&1
assert_eq 'only autoload.files modules discovered' '["Acme_Main"]' "$(jq -c .modules "$TEST_ROOT/result.json")"
assert_eq 'module stdout isolated from JSON' true "$(grep -qF 'module output cannot corrupt JSON' "$TEST_ROOT/registration.log" && echo true)"
printf '{"name":"acme/modules"}\n' > "$PACKAGE/composer.json"
if php "$SCRIPT_DIR/registration-proof.php" "$PACKAGE" "$VENDOR" magento2-module "$TEST_ROOT/result.json" > "$TEST_ROOT/fallback.log" 2>&1; then
  assert_eq 'walk fallback discovers undeclared module' rejected accepted
else
  assert_eq 'absent autoload.files uses walk fallback' true "$(grep -qF 'Acme_Unused is not registered' "$TEST_ROOT/fallback.log" && echo true)"
fi
printf '\n%s passed, %s failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]
