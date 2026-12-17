#!/usr/bin/env bash
set -eo pipefail

ROOT=$(realpath "$GITHUB_WORKSPACE")
SCOPE=$(pwd -P)
if [[ "$SCOPE" != "$ROOT" && "$SCOPE" != "$ROOT/"* ]]; then
  echo '::error::The path must resolve inside GITHUB_WORKSPACE.'
  exit 1
fi
FILE_LIST=$(mktemp)
trap 'rm -f "$FILE_LIST"' EXIT

drop() {
  local LEVEL=debug
  case "$FILE" in *.php|*.phtml) LEVEL=warning ;; esac
  printf '::%s::Ignoring %q: %s\n' "$LEVEL" "$FILE" "$1"
}

while IFS= read -r FILE; do
  FILE="${FILE#"${FILE%%[![:space:]]*}"}"
  FILE="${FILE%"${FILE##*[![:space:]]}"}"
  case "$FILE" in
    '') drop 'blank entry'; continue ;;
    /*) drop 'absolute path'; continue ;;
    *.php|*.phtml) ;;
    *) drop 'not PHP/PHTML'; continue ;;
  esac
  RESOLVED=$(realpath "$ROOT/$FILE" 2>/dev/null) || { drop 'cannot resolve path'; continue; }
  [[ "$RESOLVED" = "$ROOT/"* ]] || { drop 'outside repository'; continue; }
  [[ "$RESOLVED" = "${SCOPE%/}/"* ]] || { drop 'outside path'; continue; }
  [ -f "$RESOLVED" ] || { drop 'not an existing regular file'; continue; }
  case "$RESOLVED" in
    *.php|*.phtml) ;;
    *) drop 'resolved file is not PHP/PHTML'; continue ;;
  esac
  printf '%s\n' "$RESOLVED" >> "$FILE_LIST"
done <<< "${FILES:-}"
sort -u "$FILE_LIST" -o "$FILE_LIST"

if [ ! -s "$FILE_LIST" ]; then
  echo '::notice::No PHP/PHTML files under path; skipping PHPCS.'
  exit 0
fi

FLAGS=("--file-list=$FILE_LIST")
[ -n "${SEVERITY:-}" ] && FLAGS+=(--severity="$SEVERITY") || true
[ -n "${WARNING_SEVERITY:-}" ] && FLAGS+=(--warning-severity="$WARNING_SEVERITY") || true
[ -n "${ERROR_SEVERITY:-}" ] && FLAGS+=(--error-severity="$ERROR_SEVERITY") || true
if [ -f .phpcs.xml ] || [ -f phpcs.xml ] || [ -f .phpcs.xml.dist ] || [ -f phpcs.xml.dist ]; then
  vendor/bin/phpcs "${FLAGS[@]}"
else
  vendor/bin/phpcs --standard=Magento2 --ignore='*vendor/*' "${FLAGS[@]}"
fi
