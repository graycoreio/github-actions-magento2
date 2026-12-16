#!/usr/bin/env bash
set -euo pipefail
if [[ -n "$LEVEL_OVERRIDE" && ! "$LEVEL_OVERRIDE" =~ ^([0-9]|10|max)$ ]]; then
  echo "::error::Invalid PHPStan level_override: use 0-10 or max." >&2
  exit 1
fi
root="$PWD"
tools="$PWD"
if [ -n "$EXTENSION_PATH" ]; then
  if [ ! -f vendor/autoload.php ]; then
    echo "::error::Missing vendor/autoload.php in Magento root. Install Magento and the extension first." >&2
    exit 1
  fi
  case "$EXTENSION_PATH" in
    /*) root=$(cd "$EXTENSION_PATH" && pwd -P) ;;
    *) root=$(cd "$GITHUB_WORKSPACE/$EXTENSION_PATH" && pwd -P) ;;
  esac
fi
constraint=$(php "$GITHUB_ACTION_PATH/version.php" "$root" "$VERSION")
runner_temp=${RUNNER_TEMP:-${TMPDIR:-/tmp}}
log_file=$(mktemp "$runner_temp/graycore-phpstan-log.XXXXXX")
echo "log_file=$log_file" >> "$GITHUB_OUTPUT"
if [ -n "$EXTENSION_PATH" ]; then
  if command -v sha256sum >/dev/null 2>&1; then
    hash=(sha256sum)
  else
    hash=(shasum -a 256)
  fi
  key=$(printf '%s\n' "$constraint" "$MAGENTO_VERSION" "$(php -r 'echo PHP_MAJOR_VERSION, ".", PHP_MINOR_VERSION;')" | ${hash[@]+"${hash[@]}"})
  tools="$runner_temp/graycore-phpstan-${key%% *}"
  mkdir -p "$tools"
  if [ ! -f "$tools/vendor/bin/phpstan" ] || [ ! -f "$tools/vendor/bitexpert/phpstan-magento/extension.neon" ]; then
    printf '%s\n' '{"config":{"allow-plugins":false}}' > "$tools/composer.json"
    composer require --working-dir="$tools" --no-interaction --no-progress --no-plugins --no-scripts \
      "phpstan/phpstan:$constraint" "bitexpert/phpstan-magento:$MAGENTO_VERSION"
  fi
fi
{
  echo "root=$root"
  echo "tools=$tools"
  echo "constraint=$constraint"
} >> "$GITHUB_OUTPUT"
