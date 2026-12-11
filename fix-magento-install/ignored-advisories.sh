#!/usr/bin/env bash
# Prints the audit.ignore entries from advisories.json that apply to a Magento version.
#
# Usage: ignored-advisories.sh <advisories.json> <project> <version>
set -euo pipefail

ADVISORIES="$1"
PROJECT="${2:-}"
VERSION="${3:-}"

case "$PROJECT" in
  magento/*) FAMILY="magento" ;;
  mage-os/*) FAMILY="mage-os" ;;
  *)         FAMILY="" ;;
esac

# `sort -V` puts patch releases where Composer does: 2.4.9 < 2.4.9-p1 < 2.4.9-p10 < 2.4.10.
less_than() {
  [ "$1" != "$2" ] && [ "$(printf '%s\n' "$1" "$2" | sort -V | head -n 1)" = "$1" ]
}

# A range is space-separated comparisons that must all hold, e.g. ">=2.4.7 <2.4.9".
in_range() {
  local version="$1" comparison operator bound
  [ -n "$version" ] && [ -n "$2" ] || return 1
  for comparison in $2; do
    operator="${comparison%%[0-9]*}"
    bound="${comparison#"$operator"}"
    case "$operator" in
      ">=") ! less_than "$version" "$bound" || return 1 ;;
      ">")  less_than "$bound" "$version" || return 1 ;;
      "<=") ! less_than "$bound" "$version" || return 1 ;;
      "<")  less_than "$version" "$bound" || return 1 ;;
      *) echo "advisories.json: unsupported comparison \"$comparison\"" >&2; exit 1 ;;
    esac
  done
}

IDS=()
while IFS=$'\t' read -r id scoped range; do
  if [ "$scoped" = "false" ] || in_range "$VERSION" "$range"; then
    IDS+=("$id")
  fi
done < <(jq -r --arg family "$FAMILY" '
  .[] | [.id, (has("magento") or has("mage-os")), (.[$family] // "")] | @tsv' "$ADVISORIES")

jq -c '
  map(select(.id as $id | $ARGS.positional | index($id)))
  | map({(.id): {apply: "block", reason}}) | add // {}' "$ADVISORIES" --args "${IDS[@]+"${IDS[@]}"}"
