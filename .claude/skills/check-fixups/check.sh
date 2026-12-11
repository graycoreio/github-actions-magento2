#!/usr/bin/env bash
# Reports, for every advisory listed in fix-magento-install/advisories.json, whether a
# currently-supported Magento or Mage-OS version still cannot resolve a patched release.
#
# Usage: bash .claude/skills/check-fixups/check.sh   (from anywhere in the repo)
set -euo pipefail

for tool in composer curl jq node; do
  command -v "$tool" > /dev/null || { echo "$tool is not on PATH" >&2; exit 2; }
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Composer only blocks insecure packages from 2.9 on; an older one would call everything patched.
if ! composer --version 2> /dev/null | awk 'NR == 1 {split($3, v, "."); exit !(v[1] > 2 || (v[1] == 2 && v[2] >= 9))}'; then
  echo "composer 2.9+ is required" >&2
  exit 2
fi

: > "$WORK/matrix"
INPUT_KIND=currently-supported INPUT_PROJECT=ecosystem INPUT_INCLUDE_SERVICES=false \
  GITHUB_OUTPUT="$WORK/matrix" node "$ROOT/supported-version/dist/index.js" > /dev/null
SUPPORTED="$(sed -n 2p "$WORK/matrix" | jq -r '.include[] | "\(.magento) \(.repository)"')"

# The constraint a product metapackage puts on a package. Repository metadata is minified:
# each release only lists what changed since the one before it.
constraint_for() {
  local repository="$1" product="$2" version="$3" package="$4" file
  file="$WORK/$(tr '/:' '__' <<< "$repository$product").json"
  [ -f "$file" ] || curl -fsSL "${repository%/}/p2/$product.json" -o "$file"
  jq -r --arg p "$product" --arg v "$version" --arg k "$package" '
    reduce .packages[$p][] as $release ({current: {}, all: []};
      .current = ((.current + $release) | with_entries(select(.value != "__unset")))
      | .all += [.current])
    | .all[] | select(.version == $v) | .require[$k] // empty' "$file"
}

# Asks Composer itself whether the constraint resolves with no advisories ignored.
resolve() {
  local package="$1" constraint="$2" dir
  dir="$WORK/$(tr -c 'A-Za-z0-9\n' '_' <<< "$package $constraint")"
  if [ ! -f "$dir/output" ]; then
    mkdir -p "$dir"
    jq -n --arg p "$package" --arg c "$constraint" '{require: {($p): $c}}' > "$dir/composer.json"
    (cd "$dir" && composer update --dry-run --no-install --no-plugins --ignore-platform-reqs --no-interaction > output 2>&1) || true
  fi
  cat "$dir/output"
}

IGNORED="$(jq -r '.[] | "\(.id) \(.package)"' "$ROOT/fix-magento-install/advisories.json")"

if [ -z "$IGNORED" ]; then
  echo "No ignored advisories found in fix-magento-install/advisories.json"
  exit 0
fi

# Which advisories the action would ignore for a version, by its own range rules.
applied_to() {
  local magento="$1" file
  file="$WORK/applied_$(tr -c 'A-Za-z0-9\n' '_' <<< "$magento")"
  [ -f "$file" ] || bash "$ROOT/fix-magento-install/ignored-advisories.sh" \
    "$ROOT/fix-magento-install/advisories.json" "${magento%%:*}" "${magento##*:}" | jq -r 'keys[]' > "$file"
  cat "$file"
}

REMOVABLE=()
MISMATCHES=0
while read -r id package; do
  needed=false
  printf '\n%s  %s\n' "$id" "$package"

  while read -r magento repository; do
    product="${magento%%:*}"
    product="${product/\/project-//product-}"
    constraint="$(constraint_for "$repository" "$product" "${magento##*:}" "$package")"

    if applied_to "$magento" | grep -qx "$id"; then applied="ignored"; else applied="not ignored"; fi

    if [ -z "$constraint" ]; then
      printf '  %-45s %-11s not required by %s (check transitive requirements by hand)\n' "$magento" "$applied" "$product"
      continue
    fi

    output="$(resolve "$package" "$constraint")"
    note=""
    if grep -q "$id" <<< "$output"; then
      needed=true
      if [ "$applied" = "not ignored" ]; then note="  <- RANGE MISSES THIS VERSION"; MISMATCHES=$((MISMATCHES + 1)); fi
      printf '  %-45s %-11s %-10s STILL BLOCKED%s\n' "$magento" "$applied" "$constraint" "$note"
    elif locked="$(grep -oE "Locking $package \([^)]+\)" <<< "$output")"; then
      if [ "$applied" = "ignored" ]; then note="  <- range can exclude this version"; MISMATCHES=$((MISMATCHES + 1)); fi
      printf '  %-45s %-11s %-10s patched: %s%s\n' "$magento" "$applied" "$constraint" "$(sed -E 's/.*\((.+)\)/\1/' <<< "$locked")" "$note"
    else
      printf '  %-45s %-11s %-10s not blocked by this advisory, but did not resolve (check by hand)\n' "$magento" "$applied" "$constraint"
    fi
  done <<< "$SUPPORTED"

  if $needed; then
    echo "  => keep"
  else
    echo "  => removable"
    REMOVABLE+=("$id")
  fi
done <<< "$IGNORED"

echo
if [ ${#REMOVABLE[@]} -gt 0 ]; then
  echo "Removable: ${REMOVABLE[*]}"
else
  echo "Nothing is removable."
fi
if [ "$MISMATCHES" -gt 0 ]; then
  echo "$MISMATCHES range(s) disagree with what Composer resolves; see the arrows above."
fi
