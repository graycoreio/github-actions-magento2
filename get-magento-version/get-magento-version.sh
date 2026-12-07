#!/usr/bin/env bash
set -uo pipefail

WORKING_DIR="${1:-.}"
PATTERN="magento/product-(community|enterprise)-edition|mage-os/product-(community|minimal)-edition"

cd "$WORKING_DIR"

if [ -f composer.lock ]; then
  RESULT=$(jq -r --arg p "$PATTERN" '.packages[] | select(.name | test($p)) | "\(.name) \(.version)"' composer.lock | head -1)
elif [ -f composer.json ]; then
  RESULT=$(jq -r --arg p "$PATTERN" '.require | to_entries[] | select(.key | test($p)) | "\(.key) \(.value)"' composer.json | head -1)
fi

PRODUCT=$(echo "${RESULT:-}" | awk '{print $1}')
VERSION=$(echo "${RESULT:-}" | awk '{print $2}' | sed 's/^v//')
PROJECT=$(echo "$PRODUCT" | sed 's/product-/project-/')

case "$PROJECT" in
  magento/*)                          SUPPORTED_VERSION_PROJECT="magento-open-source" ;;
  mage-os/project-community-edition)  SUPPORTED_VERSION_PROJECT="mage-os" ;;
  mage-os/project-minimal-edition)    SUPPORTED_VERSION_PROJECT="mage-os-minimal" ;;
  *)                                  SUPPORTED_VERSION_PROJECT="" ;;
esac

PLATFORM_PHP_RAW=""
if [ -f composer.lock ]; then
  PLATFORM_PHP_RAW=$(jq -r '."platform-overrides".php // empty' composer.lock)
fi
if [ -z "$PLATFORM_PHP_RAW" ] && [ -f composer.json ]; then
  PLATFORM_PHP_RAW=$(jq -r '.config.platform.php // empty' composer.json)
fi

PLATFORM_PHP=$(grep -oE '^[0-9]+\.[0-9]+' <<< "$PLATFORM_PHP_RAW" || true)
if [ -n "$PLATFORM_PHP_RAW" ] && [ -z "$PLATFORM_PHP" ]; then
  echo "::warning::Ignoring composer platform php \"$PLATFORM_PHP_RAW\": expected a major.minor version." >&2
fi

echo "version=\"$VERSION\""
echo "project=$PROJECT"
echo "supported_version_project=$SUPPORTED_VERSION_PROJECT"
echo "platform_php=$PLATFORM_PHP"
