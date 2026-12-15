---
name: friendly-pr
description: Open a friendly pull request that adds new CI (the graycoreio check-extension workflow) to a Mage-OS ecosystem extension, without fixing its code or tests. Use only for new CI PRs to extensions, when the user asks for a "friendly PR" or a CI rollout to a Mage-OS module.
---

Open one small, welcome-able PR that adds new CI to an extension in the Mage-OS ecosystem. The PR should read as a helpful gift, not a takeover: it adds something the maintainers can accept or close with no fuss.

This skill only does new CI PRs to extensions. For anything else (changes to existing CI, fixes, version bumps, non-extension projects), tell the user this skill does not cover it.

## 0. Confirm the target

Work on the repos the user provides. If they ask for a sweep ("all the modules"), list the candidates and confirm the list before opening anything. Do not open more than one PR per repo per request.

The repo must be an extension (a Magento module with a `composer.json` of type `magento2-module`) and must not already have `.github/workflows/check-extension.yml` or similar.

Look up the repo's owner and default branch with `gh repo view <owner>/<repo> --json defaultBranchRef,isArchived,url`. Skip archived repos.

## 1. Check before touching anything

- Read `CONTRIBUTING.md`, the PR template, and `CODEOWNERS` if present. Follow what they ask for.
- Search open PRs and issues for the same change: `gh pr list --repo <owner>/<repo> --search "<keywords>"` and `gh issue list` likewise. If one exists, comment there instead, or stop.
- Check whether the repo already has `.github/workflows/`, `dependabot.yml`, or `.github/check-extension.json`. Extend what is there; do not replace it.
- If maintainers have previously declined this kind of PR, do not open another. Ask the user.

## 2. Keep the change small

Allowed:
- CI wiring: a `check-extension.yml` caller using `graycoreio/github-actions-magento2/.github/workflows/check-extension.yaml@<latest tag>`. Its `compute_matrix` job uses `graycoreio/github-actions-magento2/supported-version@<latest tag>` with `project: ecosystem`, so the extension is checked against both Magento Open Source and Mage-OS. Plus `.github/check-extension.json` to switch off jobs the repo cannot pass yet (for example unit tests when there is no `Test/` directory).
- Dependabot for GitHub Actions, as `.github/dependabot.yml`. Include the `graycore-actions` group only when the workflows pull from `graycoreio/`:

  ```yaml
  version: 2
  updates:
    - package-ecosystem: "github-actions"
      directory: "/"
      schedule:
        interval: "weekly"
      cooldown:
        default-days: 3
      groups:
        graycore-actions:
          patterns:
            - "graycoreio/github-actions-magento2*"
  ```
- Fixing `composer.json` so the package installs standalone. That is the package's own bug, so fix it there.

Not allowed:
- Fixing the repo's tests, failing code, or coding-standard violations. Report them in the PR body or to the user instead.
- Changing module behaviour, version constraints the maintainers chose, or default branches.
- Bumping versions across the repo, reformatting files, or adding unrelated tooling.

Pin reusable workflows to the newest release tag of `graycoreio/github-actions-magento2`. Check it with `gh api repos/graycoreio/github-actions-magento2/tags --jq '.[0].name'`.

## 3. Fork, branch, commit

- Work in a scratch clone under the session scratchpad, not in the user's other checkouts.
- Fork with `gh repo fork <owner>/<repo> --clone=false`, then push a branch to the fork and open the PR from `<user>:<branch>`.
- Branch name: `ci/add-check-extension` or a similar short name.
- Commit message: conventional commit, one line summary, a short body. No `Co-Authored-By` trailer.

## 4. Write the PR body

Start from the pre-written template in `pr-message.md` next to this file. Fill in the placeholders (`{{TAG}}`, `{{DEFAULT_BRANCH}}`, and the optional config, Dependabot and failures lines, which you delete when they do not apply). Write the result to a markdown file (for example `<scratchpad>/PR.md`), then `gh pr create --body-file`. Keep the template's wording; only change it when the repo's PR template forces a different layout. Follow the rules in the user's CLAUDE.md for PR descriptions:

- Short. Say what changed and why, in plain bullets or sentences.
- No bolded lead-ins, no em dashes, no emoji, no AI attribution.
- No hedging or self-narration.
- Fill in the repo's PR template as-is. Add no sections.
- Note any failing checks you saw, by name, without fixing them.

Attribute the PR to the user's own GitHub account. Do not write as if the Mage-OS project or its governance has approved or requested it. A line such as "Offered by a Mage-OS community contributor" is fine. Do not claim to speak for the Mage-OS organization.

## 5. After opening

- Report the PR URL.
- Report whether the CI run started. Fork PRs often need a maintainer to approve the first run.
- Tell the user what was left out on purpose (test failures, coding-standard issues) so they can decide what to do next.
- Do not follow up with a maintainer unless the user asks, and never reopen a closed PR.

## Ground rules

- One PR per repo. Never force-push over a maintainer's branch.
- If a maintainer asks for changes, make them only when the user asks you to.
- Stop and ask the user before opening PRs against more than five repos in one go.
