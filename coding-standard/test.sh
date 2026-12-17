#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PHPCS=$(command -v phpcs)
TEST_ROOT=$(mktemp -d)
trap 'rm -rf "$TEST_ROOT"' EXIT
export GITHUB_WORKSPACE="$TEST_ROOT/repo"
mkdir -p "$GITHUB_WORKSPACE/module/vendor/bin" "$GITHUB_WORKSPACE/sibling" "$GITHUB_WORKSPACE/module/Test"
cp "$SCRIPT_DIR/../_test/demo-package/registration.php" "$GITHUB_WORKSPACE/module/"
cp -R "$SCRIPT_DIR/../_test/demo-package/Test/Unit" "$SCRIPT_DIR/../_test/demo-package/Test/Integration" "$GITHUB_WORKSPACE/module/Test/"
cp -R "$SCRIPT_DIR/../_test/demo-package/view" "$GITHUB_WORKSPACE/module/"
cp "$SCRIPT_DIR/fixtures/phpcs.xml" "$GITHUB_WORKSPACE/module/phpcs.xml"
ln -s "$PHPCS" "$GITHUB_WORKSPACE/module/vendor/bin/phpcs"
cp "$GITHUB_WORKSPACE/module/registration.php" "$GITHUB_WORKSPACE/module/with spaces.php"
cp "$GITHUB_WORKSPACE/module/registration.php" "$GITHUB_WORKSPACE/sibling/outside.php"
cp "$GITHUB_WORKSPACE/module/registration.php" "$TEST_ROOT/outside.php"
ln -s "$TEST_ROOT/outside.php" "$GITHUB_WORKSPACE/module/escape.php"
printf 'notes\n' > "$GITHUB_WORKSPACE/module/notes.txt"
ln -s notes.txt "$GITHUB_WORKSPACE/module/link.php"
mkdir "$GITHUB_WORKSPACE/module/directory.php"
PASS=0
FAIL=0

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [ "$expected" = "$actual" ]; then
    echo "PASS: $label"
    PASS=$((PASS + 1))
  else
    echo "FAIL: $label (expected $expected, got $actual)"
    FAIL=$((FAIL + 1))
  fi
}

check() {
  STATUS=0
  OUTPUT=$(cd "${2:-$GITHUB_WORKSPACE/module}" && FILES="$1" bash "$SCRIPT_DIR/check-files.sh" 2>&1) || STATUS=$?
}

check_skip() {
  check "$2"
  assert_eq "$1: status" 0 "$STATUS"
  assert_eq "$1: notice" '::notice::No PHP/PHTML files under path; skipping PHPCS.' "$(sed -E '/^::(debug|warning)::/d' <<< "$OUTPUT")"
  assert_eq "$1: diagnostic" 0 "$(grep -Eq "$3" <<< "$OUTPUT"; echo $?)"
}

check_file() {
  check "$2"
  assert_eq "$1: status" 1 "$STATUS"
  local status=0
  sed -E '/^::(debug|warning)::/d' <<< "$OUTPUT" | jq -e --arg suffix "/$3" '
    .files | to_entries | length == 1 and (.[0].key | endswith($suffix)) and
    any(.[0].value.messages[]; .message | test("^Line exceeds maximum limit of 10 characters; contains [0-9]+ characters$"))
  ' > /dev/null || status=$?
  assert_eq "$1: only selected file and expected message" 0 "$status"
}

check_file 'selected violation' 'module/Test/Unit/ItWorksTest.php' 'Test/Unit/ItWorksTest.php'
check_skip 'non-PHP skip' 'module/notes.txt' '^::debug::.*: not PHP/PHTML$'
check_skip 'outside path' 'sibling/outside.php' '^::warning::.*: outside path$'
check_skip 'symlink targets' $'module/escape.php\nmodule/link.php' '^::warning::.*: outside repository$'
assert_eq 'non-PHP symlink warning' 0 "$(grep -q '^::warning::.*: resolved file is not PHP/PHTML$' <<< "$OUTPUT"; echo $?)"
check_skip 'absolute path' "$TEST_ROOT/outside.php" '^::warning::.*: absolute path$'
check_skip 'missing or directory' $'module/missing.php\nmodule/directory.php' '^::warning::.*: not an existing regular file$'
assert_eq 'both dropped PHP entries warn' 2 "$(grep -c '^::warning::' <<< "$OUTPUT")"
check_file 'CRLF, whitespace, spaces and duplicates' $'\r\n \tmodule/with spaces.php \t\r\n\nmodule/./with spaces.php' 'with spaces.php'
check_file 'PHTML' 'module/view/frontend/templates/demo.phtml' 'demo.phtml'
check_file 'ordinary exclusion' $'module/registration.php\nmodule/Test/Integration/ItWorksTest.php' 'registration.php'
check 'module/Test/Integration/ItWorksTest.php'
assert_eq 'all excluded: PHPCS status' 0 "$STATUS"
assert_eq 'all excluded: PHPCS JSON' '{"totals":{"errors":0,"warnings":0,"fixable":0},"files":{}}' "$OUTPUT"
check 'module/registration.php' "$TEST_ROOT"
assert_eq 'path outside workspace: status' 1 "$STATUS"
assert_eq 'path outside workspace: error' '::error::The path must resolve inside GITHUB_WORKSPACE.' "$OUTPUT"

printf '%s passed, %s failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
