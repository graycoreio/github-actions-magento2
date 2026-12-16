#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEST_ROOT=$(mktemp -d)
trap 'rm -rf "$TEST_ROOT"' EXIT
TEST_ROOT=$(cd "$TEST_ROOT" && pwd -P)
export RUNNER_TEMP="$TEST_ROOT/runner" COMPOSER_HOME="$TEST_ROOT/composer-home" COMPOSER_DISABLE_NETWORK=1
mkdir -p "$RUNNER_TEMP"
PASS=0
FAIL=0
DEFAULT_STAGE=$(awk '
  /^  stage:/ { stage = 1; next }
  stage && /default:/ { gsub(/[\" ]/, "", $2); print $2; exit }
' "$SCRIPT_DIR/action.yml")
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

run_step() {
  local step="$1"
  awk -v step="$step" '
    /^    - name: / { active = ($0 == "    - name: " step); block = 0 }
    active && /^      run: / {
      if ($0 == "      run: |") { block = 1; next }
      sub(/^      run: /, ""); print; next
    }
    block && /^        / { sub(/^        /, ""); print; next }
    block { block = 0 }
  ' "$SCRIPT_DIR/action.yml" | bash -e -o pipefail
}

fixture() {
  local case_name="$1" locked="$2"
  export SOURCE_FOLDER="$TEST_ROOT/$case_name/source" MAGENTO_DIRECTORY="$TEST_ROOT/$case_name/project"
  mkdir -p "$SOURCE_FOLDER/Test" "$SOURCE_FOLDER/vendor" "$MAGENTO_DIRECTORY"
  printf '{"name":"acme/demo","extra":{"branch-alias":{"dev-feature":"1.0.x-dev"}}}\n' > "$SOURCE_FOLDER/composer.json"
  printf 'original\n' > "$SOURCE_FOLDER/file.txt"
  printf 'test\n' > "$SOURCE_FOLDER/Test/check.txt"
  printf 'excluded\n' > "$SOURCE_FOLDER/vendor/file.txt"
  cat > "$MAGENTO_DIRECTORY/composer.json" <<'JSON'
{"name":"acme/project","require":{},"repositories":[{"type":"package","package":{"name":"acme/demo","version":"1.2.3","type":"metapackage"}},{"type":"package","package":{"name":"acme/extra","version":"1.0.0","type":"metapackage"}},{"packagist.org":false}],"config":{"allow-plugins":false}}
JSON
  if [[ "$locked" == true ]]; then
    jq '.require["acme/demo"]="1.2.3"' "$MAGENTO_DIRECTORY/composer.json" > "$TEST_ROOT/project.json"
    cp "$TEST_ROOT/project.json" "$MAGENTO_DIRECTORY/composer.json"
  fi
  export GITHUB_OUTPUT="$TEST_ROOT/$case_name/outputs" EXTENSION_PATH="$SOURCE_FOLDER" ACTION_PATH="$SCRIPT_DIR"
  export EXTRA_REQUIREMENTS='acme/extra:1.0.0'
  : > "$GITHUB_OUTPUT"
}

run_action() {
  local stage="${1:-$DEFAULT_STAGE}"
  run_step 'Get package name'
  export PACKAGE_NAME
  PACKAGE_NAME=$(sed -n 's/^name=//p' "$GITHUB_OUTPUT" | tail -1)
  (
    cd "$MAGENTO_DIRECTORY"
    run_step 'Resolve Magento project'
    run_step 'Get locked extension version'
  )
  export LOCKED_VERSION VERSION
  VERSION=$(sed -n 's/^version=//p' "$GITHUB_OUTPUT" | tail -1)
  LOCKED_VERSION="$VERSION"
  if [[ "$stage" == true ]]; then
    run_step 'Stage extension checkout'
  elif [[ -z "$VERSION" ]]; then
    (cd "$MAGENTO_DIRECTORY"; run_step 'Add extension repository')
  else
    (cd "$MAGENTO_DIRECTORY"; run_step 'Add extension repository as the locked version')
  fi
  (cd "$MAGENTO_DIRECTORY"; run_step 'Require extension')
}

for locked in false true; do
  fixture "default-$locked" "$locked"
  run_action
  assert_eq "stage unset: package output (locked=$locked)" acme/demo "$PACKAGE_NAME"
  assert_eq "stage unset: no staging output (locked=$locked)" '' "$(sed -n 's/^staging_path=//p' "$GITHUB_OUTPUT")"
  assert_eq "stage unset: repository (locked=$locked)" "$SOURCE_FOLDER" "$(jq -r '.repositories | if type == "array" then .[0] else .local end | .url' "$MAGENTO_DIRECTORY/composer.json")"
  expected='{"type":"path","url":"'"$SOURCE_FOLDER"'"}'
  if [[ "$locked" == true ]]; then
    expected=$(jq -cn --arg url "$SOURCE_FOLDER" '{type:"path",url:$url,options:{versions:{"acme/demo":"1.2.3"}}}')
  fi
  assert_eq "stage unset: exact repository content (locked=$locked)" "$(echo "$expected" | jq -Sc .)" "$(jq -Sc '.repositories | if type == "array" then .[0] else .local end | del(.name)' "$MAGENTO_DIRECTORY/composer.json")"
  assert_eq "stage unset: extension requirement (locked=$locked)" '@dev' "$(jq -r '.require["acme/demo"]' "$MAGENTO_DIRECTORY/composer.json")"
  assert_eq "stage unset: extra_requirements (locked=$locked)" '1.0.0' "$(jq -r '.require["acme/extra"]' "$MAGENTO_DIRECTORY/composer.json")"
done

fixture staged false
git -C "$SOURCE_FOLDER" init -q
git -C "$SOURCE_FOLDER" checkout -qb feature
git -C "$SOURCE_FOLDER" -c user.name=Fixture -c user.email=fixture@example.invalid -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -q --allow-empty -m fixture
run_action true
STAGING_PATH=$(sed -n 's/^staging_path=//p' "$GITHUB_OUTPUT" | tail -1)
assert_eq 'staging output exists' true "$([[ -d "$STAGING_PATH" ]] && echo true)"
assert_eq 'staging excludes vendor' false "$([[ -e "$STAGING_PATH/vendor" ]] && echo true || echo false)"
assert_eq 'staging excludes VCS' false "$([[ -e "$STAGING_PATH/.git" ]] && echo true || echo false)"
repo=$(jq -c '.repositories | if type == "array" then .[0] else .local end' "$MAGENTO_DIRECTORY/composer.json")
assert_eq 'copies required' false "$(echo "$repo" | jq -r '.options.symlink')"
assert_eq 'repository restricted to package' '["acme/demo"]' "$(echo "$repo" | jq -c '.only')"
assert_eq 'Composer branch guess preserved' dev-feature "$(echo "$repo" | jq -r '.options.versions["acme/demo"]')"
(cd "$MAGENTO_DIRECTORY"; composer install --no-interaction --no-progress)
first_reference=$(jq -r '.packages[] | select(.name=="acme/demo") | .dist.reference' "$MAGENTO_DIRECTORY/composer.lock")
printf 'changed after stamp restore\n' > "$SOURCE_FOLDER/file.txt"
run_step 'Stage extension checkout'
(cd "$MAGENTO_DIRECTORY"; run_step 'Require extension'; composer install --no-interaction --no-progress)
second_reference=$(jq -r '.packages[] | select(.name=="acme/demo") | .dist.reference' "$MAGENTO_DIRECTORY/composer.lock")
assert_eq 'content change updates dist reference' true "$([[ "$first_reference" != "$second_reference" ]] && echo true)"
assert_eq 'existing vendor refreshed after content change' 'changed after stamp restore' "$(cat "$MAGENTO_DIRECTORY/vendor/acme/demo/file.txt")"

fixture primary-alias false
printf '{"name":"acme/demo","extra":{"branch-alias":{"dev-main":"1.x-dev"}}}\n' > "$SOURCE_FOLDER/composer.json"
git -C "$SOURCE_FOLDER" init -q
git -C "$SOURCE_FOLDER" checkout -qb main
git -C "$SOURCE_FOLDER" add .
git -C "$SOURCE_FOLDER" -c user.name=Fixture -c user.email=fixture@example.invalid -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -qm main
git -C "$SOURCE_FOLDER" checkout -qb feature
printf 'feature content\n' > "$SOURCE_FOLDER/feature.txt"
git -C "$SOURCE_FOLDER" add feature.txt
git -C "$SOURCE_FOLDER" -c user.name=Fixture -c user.email=fixture@example.invalid -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -qm feature
cp "$MAGENTO_DIRECTORY/composer.json" "$TEST_ROOT/before-alias.json"
(cd "$MAGENTO_DIRECTORY"; composer config repositories.local path "$SOURCE_FOLDER"; composer require 'acme/demo:^1.0@dev' --no-install -W)
unstaged_version=$(jq -r '.packages[] | select(.name=="acme/demo") | .version' "$MAGENTO_DIRECTORY/composer.lock")
cp "$TEST_ROOT/before-alias.json" "$MAGENTO_DIRECTORY/composer.json"
rm "$MAGENTO_DIRECTORY/composer.lock"
LOCKED_VERSION=''
run_step 'Stage extension checkout'
repository=$(jq -c '.repositories | if type == "array" then .[0] else .local end' "$MAGENTO_DIRECTORY/composer.json")
assert_eq 'primary version retains main branch alias on feature branch' dev-main "$(echo "$repository" | jq -r '.options.versions["acme/demo"]')"
assert_eq 'clean checkout identity is HEAD' "$(git -C "$SOURCE_FOLDER" rev-parse HEAD)" "$(echo "$repository" | jq -r '.options["checkout-identity"]')"
(cd "$MAGENTO_DIRECTORY"; composer require 'acme/demo:^1.0@dev' --no-install -W; composer install --no-interaction --no-progress)
staged_version=$(jq -r '.packages[] | select(.name=="acme/demo") | .version' "$MAGENTO_DIRECTORY/composer.lock")
assert_eq 'staged and unstaged resolve ^1.0@dev identically' "$unstaged_version" "$staged_version"
assert_eq 'resolved primary alias package' dev-main "$staged_version"
assert_eq 'feature checkout contents installed' 'feature content' "$(cat "$MAGENTO_DIRECTORY/vendor/acme/demo/feature.txt")"
printf 'uncommitted content\n' > "$SOURCE_FOLDER/feature.txt"
run_step 'Stage extension checkout'
repository=$(jq -c '.repositories | if type == "array" then .[0] else .local end' "$MAGENTO_DIRECTORY/composer.json")
assert_eq 'dirty checkout uses content hash' 64 "$(echo "$repository" | jq -r '.options["checkout-identity"] | length')"

fixture no-git false
LOCKED_VERSION=''
run_step 'Stage extension checkout'
repository=$(jq -c '.repositories | if type == "array" then .[0] else .local end' "$MAGENTO_DIRECTORY/composer.json")
assert_eq 'version without Git falls back to dev-checkout' dev-checkout "$(echo "$repository" | jq -r '.options.versions["acme/demo"]')"
LOCKED_VERSION=1.2.3
run_step 'Stage extension checkout'
repository=$(jq -c '.repositories | if type == "array" then .[0] else .local end' "$MAGENTO_DIRECTORY/composer.json")
assert_eq 'locked version overrides fallback' 1.2.3 "$(echo "$repository" | jq -r '.options.versions["acme/demo"]')"
LOCKED_VERSION=''
jq '.version="2.0.0"' "$SOURCE_FOLDER/composer.json" > "$TEST_ROOT/source.json"
cp "$TEST_ROOT/source.json" "$SOURCE_FOLDER/composer.json"
run_step 'Stage extension checkout'
repository=$(jq -c '.repositories | if type == "array" then .[0] else .local end' "$MAGENTO_DIRECTORY/composer.json")
assert_eq 'manifest version precedes fallback' 2.0.0 "$(echo "$repository" | jq -r '.options.versions["acme/demo"]')"

fixture containment false
export RUNNER_TEMP="$SOURCE_FOLDER"
if php "$SCRIPT_DIR/prepare.php" > "$TEST_ROOT/containment.log" 2>&1; then
  assert_eq 'unsafe staging rejected' rejected accepted
else
  assert_eq 'unsafe staging diagnostic' true "$(grep -qF 'staging must be outside' "$TEST_ROOT/containment.log" && echo true)"
fi
assert_eq 'containment check creates no directory' 0 "$(find "$SOURCE_FOLDER" -maxdepth 1 -name 'acme-demo-*' | wc -l | tr -d ' ')"

export RUNNER_TEMP="$TEST_ROOT/runner"
php_bin=$(command -v php)
if PATH="$TEST_ROOT/empty-path" "$php_bin" "$SCRIPT_DIR/prepare.php" > "$TEST_ROOT/rsync.log" 2>&1; then
  assert_eq 'missing rsync rejected' rejected accepted
else
  assert_eq 'missing rsync diagnostic' true "$(grep -qF 'staging requires rsync on PATH' "$TEST_ROOT/rsync.log" && echo true)"
fi

fixture helper-parity false
mkdir -p "$SOURCE_FOLDER/_ghamagento/deps" "$SOURCE_FOLDER/source-deps" "$SOURCE_FOLDER/src/.svn"
cp "$MAGENTO_DIRECTORY/composer.json" "$SOURCE_FOLDER/_ghamagento/composer.json"
jq '.config={"vendor-dir":"source-deps"}' "$SOURCE_FOLDER/composer.json" > "$TEST_ROOT/helpers-manifest.json"
cp "$TEST_ROOT/helpers-manifest.json" "$SOURCE_FOLDER/composer.json"
printf 'included\n' > "$SOURCE_FOLDER/src/included.txt"
printf 'excluded\n' > "$SOURCE_FOLDER/source-deps/excluded.txt"
printf 'excluded\n' > "$SOURCE_FOLDER/src/.svn/excluded.txt"
ln -s src/included.txt "$SOURCE_FOLDER/link"
cat > "$TEST_ROOT/check-helpers.php" <<'PHP'
<?php
require $argv[1];
$excluded = exclusions($argv[2], $argv[3], vendorPath($argv[3]));
$tree = fileTree($argv[2], $excluded);
sort($excluded);
ksort($tree);
echo json_encode(['exclusions' => $excluded, 'files' => $tree], JSON_THROW_ON_ERROR);
PHP
left=$(php "$TEST_ROOT/check-helpers.php" "$SCRIPT_DIR/common.php" "$SOURCE_FOLDER" "$SOURCE_FOLDER/_ghamagento")
right=$(php "$TEST_ROOT/check-helpers.php" "$SCRIPT_DIR/../verify-extension/common.php" "$SOURCE_FOLDER" "$SOURCE_FOLDER/_ghamagento")
assert_eq 'duplicated exclusions and fileTree helpers agree' "$left" "$right"
assert_eq 'helper parity includes regular file and symlink' true "$(echo "$left" | jq -r '.files | has("src/included.txt") and has("link")')"
assert_eq 'helper parity excludes configured source vendor and nested Magento' true "$(echo "$left" | jq -r '.exclusions | index("source-deps") != null and index("_ghamagento") != null')"

printf '\n%s passed, %s failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]
