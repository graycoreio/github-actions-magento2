#!/usr/bin/env bash

# Sourced from the check step, with the directory under test as the working directory.
select_changed_files() {
  local base="${BASE_REF:-}" separator='..' diff_file file shallow
  local parents first second extra head
  local fetch_flags=()
  FILES=(.)
  if [ -z "$base" ]; then
    case "${EVENT_NAME:-}" in
      pull_request|pull_request_target)
        base="${PR_BASE_SHA:-}"
        separator='...'
        ;;
      push) base="${PUSH_BEFORE:-}" ;;
      merge_group) base="${MERGE_GROUP_BASE_SHA:-}" ;;
      *)
        echo 'Changed-file selection is unavailable for this event; checking all files.'
        return 0
        ;;
    esac
  fi
  if [ -z "$base" ] || [[ "$base" =~ ^0+$ ]]; then
    echo '::warning::The base ref is missing or is the all-zero new-branch ref; checking all files.'
    return 0
  fi
  if [[ "$base" = -* || "$base" = *:* || "$base" =~ [[:space:]] ]] ||
      { ! [[ "$base" =~ ^[[:xdigit:]]{7,40}$ ]] && ! git check-ref-format --allow-onelevel "$base"; }; then
    echo '::warning::Invalid base ref; checking all files.'
    return 0
  fi
  if ! git rev-parse --git-dir >/dev/null 2>&1; then
    echo '::warning::The path is not inside a Git repository; checking all files.'
    return 0
  fi
  if ! git rev-parse --verify --quiet HEAD >/dev/null; then
    echo '::warning::The repository has no commit yet; checking all files.'
    return 0
  fi
  parents="$(git cat-file commit HEAD | sed -n '1,/^$/s/^parent //p')"
  read -r first second extra <<< "${parents//$'\n'/ }"
  head="$(git rev-parse HEAD)"
  if [ -z "${BASE_REF:-}" ] && [ "${EVENT_NAME:-}" = pull_request_target ] &&
      [ "$head" != "${PR_HEAD_SHA:-}" ] &&
      { [ -z "$second" ] || [ "$second" != "${PR_HEAD_SHA:-}" ]; }; then
    echo '::warning::pull_request_target checkout does not match the PR head or its merge commit; checking all files.'
    return 0
  fi
  shallow="$(git rev-parse --is-shallow-repository)"
  if ! git rev-parse --verify --quiet --end-of-options "${base}^{commit}" >/dev/null; then
    echo 'Base commit is missing; fetching it from origin.'
    if [ "$shallow" = true ]; then
      fetch_flags+=(--depth=1)
    fi
    if ! GIT_TERMINAL_PROMPT=0 git fetch --no-tags ${fetch_flags[@]+"${fetch_flags[@]}"} origin "$base"; then
      echo '::warning::Could not fetch the base commit; checking all files.'
      return 0
    fi
    base="$(git rev-parse FETCH_HEAD)"
  fi
  if ! git rev-parse --verify --quiet --end-of-options "${base}^{commit}" >/dev/null; then
    echo '::warning::Base commit is still unavailable after fetching; checking all files.'
    return 0
  fi
  if [ "$separator" = '...' ] && ! git merge-base "$base" HEAD >/dev/null; then
    if [ -n "$second" ] && [ -z "$extra" ] && [ "$first" = "$(git rev-parse "$base")" ]; then
      separator='..'
      echo 'Using the checkout merge commit first parent as the PR base.'
    else
      echo '::warning::Could not find the PR merge base; checking all files. Use fetch-depth: 0 when checking out a PR head with distant history.'
      return 0
    fi
  fi
  diff_file="$(mktemp)"
  if ! git diff --no-ext-diff --no-textconv --name-only -z --relative --diff-filter=ACMR \
      "${base}${separator}HEAD" -- . > "$diff_file"; then
    rm -f "$diff_file"
    echo '::warning::Could not compute the diff; checking all files.'
    return 0
  fi
  FILES=()
  while IFS= read -r -d '' file; do
    case "$file" in
      *.php|*.phtml) FILES+=("./$file") ;;
    esac
  done < "$diff_file"
  rm -f "$diff_file"
  printf 'Selected %s changed PHP/PHTML file(s) under path.\n' "${#FILES[@]}"
  if [ "${#FILES[@]}" -gt 0 ]; then
    printf '  %q\n' "${FILES[@]}"
  fi
}
