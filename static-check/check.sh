#!/usr/bin/env bash
set -euo pipefail

helper="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/check.php"
source_folder=${SOURCE_FOLDER:-${GITHUB_WORKSPACE:-$PWD}}
export GITHUB_WORKSPACE="${GITHUB_WORKSPACE:-$PWD}"
if ! cd "$source_folder" 2>/dev/null; then
    printf 'path: FAIL (cannot enter %s)\n' "$source_folder"
    exit 1
fi
IFS=',' read -r -a checks <<< "${CHECKS-validate,metadata,lint}"
if [[ ${#checks[@]} -eq 0 ]]; then
    echo 'checks: FAIL (select at least one check)'
    exit 1
fi
failed=0
seen=','
for check in "${checks[@]}"; do
    check="${check//[[:space:]]/}"
    if [[ -z "$check" || "$seen" == *",${check},"* ]]; then continue; fi
    seen+="${check},"
    result=0
    if [[ ( "$check" == validate || "$check" == metadata ) && ! -f composer.json ]]; then
        if [[ $check == validate ]]; then php "$helper" validate-error 'composer.json: missing file'; fi
        printf '%s: FAIL (composer.json: missing file)\n' "$check"
        failed=1
        continue
    fi
    case "$check" in
        validate)
            read -r -a args <<< "${COMPOSER_VALIDATE_ARGS---no-check-lock}"
            composer --no-plugins --no-scripts validate --no-interaction ${args[@]+"${args[@]}"} || result=$?
            if [[ "$result" -ne 0 ]]; then
                php "$helper" validate-error "Composer validation failed"
            fi
            ;;
        metadata)
            php "$helper" metadata || result=$?
            ;;
        lint)
            find . -type d \( -name '.*' ! -name . -o -name vendor -o -name node_modules -o -name _ghamagento \) -prune -o \
                -type f \( -name '*.php' -o -name '*.phtml' \) -print0 \
                | xargs -0 -r -P "$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)" -n 50 php "$helper" lint || result=$?
            ;;
        *)
            printf 'Unknown check: %s\n' "$check"
            result=1
            ;;
    esac
    if [[ "$result" -eq 0 ]]; then
        printf '%s: PASS\n' "$check"
    else
        printf '%s: FAIL\n' "$check"
        failed=1
    fi
done
if [[ "$seen" == ',' ]]; then
    echo 'checks: FAIL (select at least one check)'
    failed=1
fi
exit "$failed"
