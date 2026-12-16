#!/usr/bin/env bash
set -euo pipefail
runner_temp=${RUNNER_TEMP:-${TMPDIR:-/tmp}}
selected="$CONFIGURATION"
if [ -z "$selected" ]; then
  for candidate in phpstan.neon phpstan.neon.dist phpstan.dist.neon; do
    if [ -f "$DISCOVERY_ROOT/$candidate" ]; then
      if [ -n "$EXTENSION_PATH" ]; then
        selected="$DISCOVERY_ROOT/$candidate"
      else
        selected="$candidate"
      fi
      break
    fi
  done
fi
if [ -n "$EXTENSION_PATH" ] && [ "$ANALYZE_PATH" != '.' ]; then
  echo "::warning::path is ignored in extension mode; analysing extension_path." >&2
elif [ -n "$selected" ] && [ "$ANALYZE_PATH" != '.' ]; then
  echo "::warning::path is ignored when using a repository configuration." >&2
fi
if [ -n "$selected" ]; then
  if [ -n "$BASELINE" ]; then
    echo "::warning::baseline is ignored when using a repository configuration; include it in that config." >&2
  fi
  echo "PHPStan configuration: $selected" >&2
  if [ -n "$EXTENSION_PATH" ]; then
    case "$selected" in
      /*) repository_config="$selected" ;;
      *) repository_config="$PWD/$selected" ;;
    esac
    generated="$(mktemp -d "$runner_temp/graycore-phpstan-config.XXXXXX")/phpstan.neon"
    php "$GITHUB_ACTION_PATH/wrapper.php" "$TOOL_DIRECTORY" "$repository_config" > "$generated"
    echo "file=$generated" >> "$GITHUB_OUTPUT"
  else
    echo "file=$selected" >> "$GITHUB_OUTPUT"
  fi
  exit 0
fi
if [ -n "$EXTENSION_PATH" ]; then
  generated="$(mktemp -d "$runner_temp/graycore-phpstan-config.XXXXXX")/phpstan.neon"
  php "$GITHUB_ACTION_PATH/default-config.php" "$DISCOVERY_ROOT" "$PWD" "$TOOL_DIRECTORY" "$LEVEL" "$BASELINE" > "$generated"
  echo "PHPStan configuration: $generated" >&2
  echo "file=$generated" >> "$GITHUB_OUTPUT"
  exit 0
fi

## Generated outside the checkout so the caller's repository is left untouched.
## Relative paths in a neon resolve against the config file, so every path is absolute.
GENERATED="$(mktemp -d "$runner_temp/graycore-phpstan-config.XXXXXX")/phpstan.neon"
case "$ANALYZE_PATH" in
  /*) ABSOLUTE_PATH="$ANALYZE_PATH" ;;
  *) ABSOLUTE_PATH="$PWD/$ANALYZE_PATH" ;;
esac
cat > "$GENERATED" << EOF
includes:
    - ${PWD}/vendor/bitexpert/phpstan-magento/extension.neon
parameters:
    level: ${LEVEL}
    paths:
        - ${ABSOLUTE_PATH}
EOF

## Analyzing the project root would walk into Magento itself. An extension is
## instead analyzed from where Composer installed it, so there the project's
## vendor/ must stay in scope and only the extension's own nested one is dropped.
case "$ABSOLUTE_PATH" in
  "$PWD/vendor"|"$PWD/vendor/"*)
cat >> "$GENERATED" << EOF
    excludePaths:
        analyse:
            - ${ABSOLUTE_PATH}/vendor/*
EOF
    ;;
  *)
cat >> "$GENERATED" << EOF
    excludePaths:
        analyse:
            - ${PWD}/vendor/*
            - ${PWD}/generated/*
            - ${PWD}/var/*
            - ${PWD}/dev/*
            - ${PWD}/setup/*
EOF
    ;;
esac

## Magento\TestFramework ships in magento2-base's dev/tests, so it exists only inside
## a full Magento install. Analyzing an extension against its own dependencies cannot
## resolve it, and every integration test would report class.notFound.
if [ ! -d "dev/tests/integration/framework" ]; then
cat >> "$GENERATED" << EOF
            - ${PWD}/*Test/Integration/*
            - ${PWD}/*Test/Api/*
EOF
fi

if [ -n "$BASELINE" ]; then
  mv "$GENERATED" "${GENERATED}.base"
  php "$GITHUB_ACTION_PATH/baseline.php" "$PWD" "$BASELINE" "${GENERATED}.base" > "$GENERATED"
fi
echo "PHPStan configuration: $GENERATED" >&2
echo "file=$GENERATED" >> "$GITHUB_OUTPUT"
