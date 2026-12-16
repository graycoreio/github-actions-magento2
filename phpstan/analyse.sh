#!/usr/bin/env bash
set -euo pipefail
FLAGS=()
[ -n "$ERROR_FORMAT" ] && FLAGS+=(--error-format="$ERROR_FORMAT") || true
[ -n "$LEVEL_OVERRIDE" ] && FLAGS+=(--level="$LEVEL_OVERRIDE") || true
if [ -n "$EXTENSION_PATH" ]; then
  FLAGS+=(--autoload-file="$PWD/vendor/autoload.php")
fi
EXTRA_ARGS=()
read -r -a EXTRA_ARGS <<< "${PHPSTAN_ARGS//$'\n'/ }" || true
echo "PHPStan constraint: $CONSTRAINT" >&2
"$TOOL_DIRECTORY/vendor/bin/phpstan" --version --no-ansi >&2
"$TOOL_DIRECTORY/vendor/bin/phpstan" analyse \
  --configuration="$CONFIGURATION" \
  --memory-limit="$MEMORY_LIMIT" \
  --no-progress \
  ${FLAGS[@]+"${FLAGS[@]}"} ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"} | tee "$LOG_FILE"
