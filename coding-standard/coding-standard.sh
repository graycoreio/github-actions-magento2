#!/usr/bin/env bash
set -euo pipefail

# Runs PHPCS from the module directory.
#
# Environment variables:
#   FILES             Newline-separated files to check, relative to the module directory.
#                     Empty: checks everything. Set: checks only those files.
#   SEVERITY          Passed to PHPCS as --severity, if set.
#   WARNING_SEVERITY  Passed to PHPCS as --warning-severity, if set.
#   ERROR_SEVERITY    Passed to PHPCS as --error-severity, if set.

FLAGS=()
if [ -n "${SEVERITY:-}" ]; then FLAGS+=(--severity="$SEVERITY"); fi
if [ -n "${WARNING_SEVERITY:-}" ]; then FLAGS+=(--warning-severity="$WARNING_SEVERITY"); fi
if [ -n "${ERROR_SEVERITY:-}" ]; then FLAGS+=(--error-severity="$ERROR_SEVERITY"); fi

# Use the module's own ruleset if it has one; otherwise check the whole module with the Magento standard.
TARGETS=()
if [ ! -f .phpcs.xml ] && [ ! -f phpcs.xml ] && [ ! -f .phpcs.xml.dist ] && [ ! -f phpcs.xml.dist ]; then
  FLAGS+=(--standard=Magento2 --ignore='*vendor/*')
  TARGETS=(.)
fi

# Keep the given files that exist.
if [ -n "${FILES:-}" ]; then
  LIST=$(mktemp)
  trap 'rm -f "$LIST"' EXIT
  while IFS= read -r FILE; do
    if [ -f "$FILE" ]; then echo "$FILE"; fi
  done <<< "$FILES" > "$LIST"

  if [ ! -s "$LIST" ]; then
    echo "::notice::None of the given files exist; skipping."
    exit 0
  fi
  TARGETS=(--file-list="$LIST")
fi

vendor/bin/phpcs "${FLAGS[@]}" "${TARGETS[@]}"
