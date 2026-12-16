#!/usr/bin/env bash
set -euo pipefail

helper="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/check.sh"
fixture=$(mktemp -d "${TMPDIR:-/tmp}/static-check-test.XXXXXX")
trap 'rm -rf "$fixture"' EXIT
export SOURCE_FOLDER="$fixture"
export COMPOSER_DISABLE_NETWORK=1
printf '{"name":"fixture/static-check-library","description":"Fixture","license":"MIT","type":"library"}\n' > "$fixture/composer.json"

expect_pattern() {
    if ! grep "$1" "$2" "$fixture/output"; then
        cat "$fixture/output"
        printf 'Missing pattern: %s\n' "$2"
        exit 1
    fi
}

expect_failure() {
    if bash "$helper" > "$fixture/output" 2>&1; then
        cat "$fixture/output"
        echo 'Expected failure'
        exit 1
    fi
    expect_pattern -Fq "$1"
}

for directory in .git .hidden; do
    mkdir -p "$fixture/$directory/etc"
    printf '<config><module' > "$fixture/$directory/etc/module.xml"
    printf '<?php !!! invalid\n' > "$fixture/$directory/broken.php"
done
export CHECKS=metadata,lint
bash "$helper" > "$fixture/output" 2>&1
expect_pattern -Fxq 'metadata: PASS'
expect_pattern -Fxq 'lint: PASS'

for selection in '' ' , , '; do
    export CHECKS="$selection"
    expect_failure 'checks: FAIL (select at least one check)'
done
export CHECKS=unknown,lint
expect_failure 'Unknown check: unknown'
expect_pattern -Fxq 'lint: PASS'
export CHECKS=' lint,, lint '
bash "$helper" > "$fixture/output" 2>&1
expect_pattern -Eq '^lint:'
test "$(grep -c '^lint:' "$fixture/output")" = 1

export CHECKS=metadata
mkdir "$fixture/etc"
printf '<config><module name="Acme_Foo"/></config>' > "$fixture/etc/module.xml"
for type in THEME LIBRARY LANGUAGE SETUP; do
    printf '<?php ComponentRegistrar::register(ComponentRegistrar::%s, "Acme_Foo", __DIR__); Other::register("x");\n' "$type" > "$fixture/registration.php"
    expect_failure 'Module Acme_Foo has no matching'
done
printf '<?php Other::register(ComponentRegistrar::register(ComponentRegistrar::THEME, "Acme_Foo", __DIR__));\n' > "$fixture/registration.php"
expect_failure 'Module Acme_Foo has no matching'
cat > "$fixture/registration.php" <<'PHP'
<?php ComponentRegistrar::register($kind, $name ?: "Acme_Foo", __DIR__);
PHP
bash "$helper" > "$fixture/output" 2>&1
expect_pattern -Fxq 'metadata: PASS'
rm "$fixture/registration.php"

printf '<config><module' > "$fixture/etc/module.xml"
expect_failure 'line=1::invalid module declaration'
printf '<config><module name="Invalid"/></config>' > "$fixture/etc/module.xml"
expect_failure 'line=1::invalid module declaration'
printf '{"type":"magento2-module"}\n' > "$fixture/composer.json"
rm "$fixture/etc/module.xml"
expect_failure 'No etc/module.xml declaring a module was found'

export CHECKS=lint
printf '<?php function duplicate() {} function duplicate() {}\n' > "$fixture/broken.php"
expect_failure 'PHP lint check error (exit 255)'
expect_pattern -Eq '::error file=.*,line=1::'
rm "$fixture/broken.php"

printf '{"name":"fixture/static-check-library","description":"Fixture","license":"MIT","type":"library"}\n' > "$fixture/composer.json"
export CHECKS=validate
export COMPOSER_VALIDATE_ARGS='--no-check-lock --no-check-publish'
bash "$helper" > "$fixture/output" 2>&1
expect_pattern -Fxq 'validate: PASS'
export COMPOSER_VALIDATE_ARGS=--unknown-static-check-option
expect_failure 'validate: FAIL'
expect_pattern -Eq '^::error file=.*composer.json::Composer validation failed$'

export CHECKS=lint
export GITHUB_WORKSPACE="$fixture/nonexistent-workspace"
printf '<?php function duplicate() {} function duplicate() {}\n' > "$fixture/broken.php"
status=0
php "$(dirname "$helper")/check.php" lint "$fixture/broken.php" > "$fixture/output" 2>&1 || status=$?
test "$status" = 1
expect_pattern -Eq '^::error file=.*broken.php,line=1::PHP lint check error'

mkdir "$fixture/batches"
for number in {1..102}; do
    printf '<?php function duplicate() {} function duplicate() {}\n' > "$fixture/batches/$number.php"
done
expect_failure 'lint: FAIL'
expect_pattern -Eq '^::error file=batches/'
test "$(grep -c '^::error file=batches/' "$fixture/output")" = 102

echo 'PASS: xargs batches continue after helper exit 1; invalid workspace handled; hidden directories pruned'
echo 'PASS: empty/unknown/duplicate selections, malformed/missing declarations, PHP execution errors, Composer argument override'
