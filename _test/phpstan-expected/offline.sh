#!/usr/bin/env bash
set -euo pipefail
repo=$(cd "$(dirname "$0")/../.." && pwd -P)
expected="$repo/_test/phpstan-expected"
scratch=$(mktemp -d "${TMPDIR:-/tmp}/phpstan-offline.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
scratch=$(cd "$scratch" && pwd -P)
magento="$scratch/magento"
source_root="$scratch/source"
mkdir -p "$magento/vendor/bin" "$magento/dev/tests/integration/framework" "$source_root/src"
export GITHUB_ACTION_PATH="$repo/phpstan" GITHUB_WORKSPACE="$source_root"
export RUNNER_TEMP="$scratch" GITHUB_OUTPUT="$scratch/outputs"
export EXTENSION_PATH='' CONFIGURATION='' ANALYZE_PATH='vendor/mage-os/magento2-demo-package'
export LEVEL=1 BASELINE='' DISCOVERY_ROOT="$magento" TOOL_DIRECTORY="$magento"
cd "$magento"
: > "$GITHUB_OUTPUT"
bash "$GITHUB_ACTION_PATH/configuration.sh" 2> "$scratch/config.stderr"
config=$(sed -n 's/^file=//p' "$GITHUB_OUTPUT")
sed "s|$magento|@ROOT@|g" "$config" > "$scratch/relative.neon"
diff -u "$expected/legacy-relative.neon" "$scratch/relative.neon"
ANALYZE_PATH="$source_root" bash "$GITHUB_ACTION_PATH/configuration.sh" 2> "$scratch/config.stderr"
config=$(sed -n 's/^file=//p' "$GITHUB_OUTPUT" | tail -1)
sed -e "s|$magento|@ROOT@|g" -e "s|$source_root|@SOURCE@|g" "$config" > "$scratch/absolute.neon"
diff -u "$expected/legacy-absolute.neon" "$scratch/absolute.neon"
echo 'PASS: frozen relative and absolute legacy configs'

(
  standalone="$scratch/standalone"
  mkdir -p "$standalone"
  cd "$standalone"
  for mode in relative absolute; do
    if [ "$mode" = relative ]; then analyze_path=.; else analyze_path="$standalone"; fi
    : > "$GITHUB_OUTPUT"
    DISCOVERY_ROOT="$standalone" TOOL_DIRECTORY="$standalone" ANALYZE_PATH="$analyze_path" \
      bash "$GITHUB_ACTION_PATH/configuration.sh" 2> "$scratch/config.stderr"
    config=$(sed -n 's/^file=//p' "$GITHUB_OUTPUT")
    sed "s|$standalone|@ROOT@|g" "$config" > "$scratch/standalone-$mode.neon"
    diff -u "$expected/standalone-$mode.neon" "$scratch/standalone-$mode.neon"
  done
)
echo 'PASS: frozen standalone extension configs with relative and absolute paths'

cat > "$magento/vendor/bin/phpstan" <<'EOF'
#!/usr/bin/env bash
if [ "$1" = --version ]; then
  echo 'PHPStan test command'
  exit 0
fi
printf '%s\n' "$@" > "$CAPTURE"
printf '%s\n' '{"totals":{"errors":0,"file_errors":0}}'
echo '::error::analyser stderr sentinel' >&2
exit "${ANALYSIS_EXIT:-0}"
EOF
chmod +x "$magento/vendor/bin/phpstan"
export CAPTURE="$scratch/argv" CONFIGURATION=frozen.neon MEMORY_LIMIT=-1 ERROR_FORMAT=''
export LEVEL_OVERRIDE='' PHPSTAN_ARGS='' LOG_FILE="$scratch/analyse.log" CONSTRAINT='^2'
bash "$GITHUB_ACTION_PATH/analyse.sh" > "$scratch/stdout" 2> "$scratch/stderr"
diff -u "$expected/legacy-argv.txt" "$CAPTURE"
diff -u "$scratch/stdout" "$LOG_FILE"
php -r 'json_decode(file_get_contents(getenv("LOG_FILE")), true, 512, JSON_THROW_ON_ERROR);'
grep -Fxq 'PHPStan constraint: ^2' "$scratch/stderr"
grep -Fxq '::error::analyser stderr sentinel' "$scratch/stderr"
if [ "$(/bin/bash -c 'echo "${BASH_VERSINFO[0]}"')" = 3 ]; then
  /bin/bash "$GITHUB_ACTION_PATH/analyse.sh" > "$scratch/stdout" 2> "$scratch/stderr"
  diff -u "$expected/legacy-argv.txt" "$CAPTURE"
  diff -u "$scratch/stdout" "$LOG_FILE"
  echo 'PASS: Bash 3.x legacy analysis with empty flag and argument arrays'
else
  echo 'PASS: empty flag and argument arrays exercised with the available Bash'
fi
ERROR_FORMAT=github bash "$GITHUB_ACTION_PATH/analyse.sh" > "$scratch/stdout" 2> "$scratch/stderr"
diff -u "$expected/legacy-github-argv.txt" "$CAPTURE"
set +e
ANALYSIS_EXIT=7 PHPSTAN_ARGS='--error-format=json --level=0' bash "$GITHUB_ACTION_PATH/analyse.sh" > "$scratch/stdout" 2> "$scratch/stderr"
result=$?
set -e
test "$result" = 7
tail -2 "$CAPTURE" > "$scratch/last-args"
printf '%s\n' '--error-format=json' '--level=0' > "$scratch/expected-args"
diff -u "$scratch/expected-args" "$scratch/last-args"
echo 'PASS: frozen legacy argv, stdout/stderr separation, trailing args and exit code'

export VERSION=not-a-version MAGENTO_VERSION='*' LEVEL_OVERRIDE=11
if bash "$GITHUB_ACTION_PATH/prepare.sh" > "$scratch/stdout" 2> "$scratch/stderr"; then exit 1; fi
grep -Fxq '::error::Invalid PHPStan level_override: use 0-10 or max.' "$scratch/stderr"
if php "$GITHUB_ACTION_PATH/version.php" "$source_root" $'^2\ninvalid' > "$scratch/stdout" 2> "$scratch/stderr"; then exit 1; fi
grep -Fxq '::error::PHPStan constraint must not contain control characters.' "$scratch/stderr"
printf '%s\n' '{"require-dev":{"phpstan/phpstan":"2.1.32"},"require":{"phpstan/phpstan":"^1.12"}}' > "$source_root/composer.json"
test "$(php "$GITHUB_ACTION_PATH/version.php" "$source_root" auto)" = 2.1.32
printf '%s\n' '{"require":{"phpstan/phpstan":"^1.12"}}' > "$source_root/composer.json"
test "$(php "$GITHUB_ACTION_PATH/version.php" "$source_root" auto)" = '^1.12'
printf '%s\n' '{}' > "$source_root/composer.json"
test "$(php "$GITHUB_ACTION_PATH/version.php" "$source_root" auto)" = '^2.0'
printf '%s\n' '{"require-dev":{"phpstan/phpstan":"^2\ninvalid"}}' > "$source_root/composer.json"
if php "$GITHUB_ACTION_PATH/version.php" "$source_root" auto > "$scratch/stdout" 2> "$scratch/stderr"; then exit 1; fi
grep -Fxq '::error::PHPStan constraint must not contain control characters.' "$scratch/stderr"
echo 'PASS: early level validation and auto/explicit constraint validation'

export CONFIGURATION='' BASELINE=missing.neon ANALYZE_PATH=.
if bash "$GITHUB_ACTION_PATH/configuration.sh" > "$scratch/stdout" 2> "$scratch/stderr"; then exit 1; fi
grep -Fq '::error::Baseline does not exist:' "$scratch/stderr"
CONFIGURATION=frozen.neon ANALYZE_PATH=src bash "$GITHUB_ACTION_PATH/configuration.sh" > "$scratch/stdout" 2> "$scratch/stderr"
grep -Fq '::warning::baseline is ignored' "$scratch/stderr"
grep -Fq '::warning::path is ignored' "$scratch/stderr"
grep -Fxq 'PHPStan configuration: frozen.neon' "$scratch/stderr"
echo 'PASS: missing baseline annotation, ignored-input warnings and selected config header'

printf 'parameters:\n    level: 1\n' > "$source_root/phpstan.neon"
export CONFIGURATION='' EXTENSION_PATH=. BASELINE='' ANALYZE_PATH=src DISCOVERY_ROOT="$source_root"
bash "$GITHUB_ACTION_PATH/configuration.sh" > "$scratch/stdout" 2> "$scratch/stderr"
wrapper=$(sed -n 's/^file=//p' "$GITHUB_OUTPUT" | tail -1)
printf "includes:\n    - '%s/vendor/bitexpert/phpstan-magento/extension.neon'\n    - '%s/phpstan.neon'\n" "$TOOL_DIRECTORY" "$source_root" > "$scratch/expected-wrapper.neon"
diff -u "$scratch/expected-wrapper.neon" "$wrapper"
grep -Fxq "PHPStan configuration: $source_root/phpstan.neon" "$scratch/stderr"
grep -Fq '::warning::path is ignored in extension mode' "$scratch/stderr"
printf 'includes:\n    - vendor/bitexpert/phpstan-magento/extension.neon\nparameters:\n    level: 1\n' > "$source_root/phpstan.neon"
bash "$GITHUB_ACTION_PATH/configuration.sh" > "$scratch/stdout" 2> "$scratch/stderr"
grep -Fq "::warning::Remove the repository config's bitexpert/phpstan-magento/extension.neon include" "$scratch/stderr"
wrapper=$(sed -n 's/^file=//p' "$GITHUB_OUTPUT" | tail -1)
diff -u "$scratch/expected-wrapper.neon" "$wrapper"
echo 'PASS: duplicate Magento extension include warns only on stderr'
rm "$source_root/phpstan.neon"
echo 'PASS: repository wrapper includes isolated Magento rules before repository config'

mkdir -p "$source_root/nested/_ghamagento" "$source_root/Test"
printf '<?php\n' > "$source_root/src/Example.php"
php "$GITHUB_ACTION_PATH/default-config.php" "$source_root" "$source_root/nested/_ghamagento" "$magento" 1 '' > "$scratch/default.neon"
if grep -Fq -- "- '$source_root/nested'" "$scratch/default.neon"; then exit 1; fi
grep -Fq -- "- '$source_root/Test'" "$scratch/default.neon"
for installed in "$magento/app/code/Vendor/Module" "$magento/vendor/vendor/module"; do
  mkdir -p "$installed/src"
  php "$GITHUB_ACTION_PATH/default-config.php" "$installed" "$magento" "$magento" 1 '' > "$scratch/installed.neon"
  grep -Fq -- "- '$installed/src'" "$scratch/installed.neon"
done
echo 'PASS: nested Magento excluded, installed extension descendants retained'

# A restricted executable search path exercises shasum and TMPDIR without downloads.
export EXTENSION_PATH=. LEVEL_OVERRIDE='' VERSION='^2' MAGENTO_VERSION='*'
printf '<?php\n' > "$magento/vendor/autoload.php"
php_version=$(php -r 'echo PHP_MAJOR_VERSION, ".", PHP_MINOR_VERSION;')
key=$(printf '%s\n' "$VERSION" "$MAGENTO_VERSION" "$php_version" | shasum -a 256)
tools="$scratch/graycore-phpstan-${key%% *}"
mkdir -p "$tools/vendor/bin" "$tools/vendor/bitexpert/phpstan-magento" "$scratch/bin"
: > "$tools/vendor/bin/phpstan"
: > "$tools/vendor/bitexpert/phpstan-magento/extension.neon"
for command in php shasum mktemp mkdir; do
  ln -s "$(command -v "$command")" "$scratch/bin/$command"
done
: > "$GITHUB_OUTPUT"
TMPDIR="$scratch" RUNNER_TEMP='' PATH="$scratch/bin" /bin/bash "$GITHUB_ACTION_PATH/prepare.sh"
grep -Fxq "tools=$tools" "$GITHUB_OUTPUT"
echo 'PASS: shasum and TMPDIR fallbacks'
