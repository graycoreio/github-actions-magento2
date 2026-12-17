# Check Report Record

A Github Action that records step outcomes for one matrix row and uploads a JSON artifact for [Check Report Render](../check-report-render/README.md).

The caller provides Node.js 24 on PATH and runs this action after its checks with `if: always()`. No npm install is needed.

## Inputs

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `label` | No | empty | Unique row label; recording fails when empty. Include job identity and matrix coordinates. |
| `steps` | No | `{}` | Caller steps context as JSON: `${{ toJSON(steps) }}`. |
| `checks` | No | all step ids | Comma-separated ids in execution order; an empty selection uses all ids. |
| `job_status` | No | `${{ job.status }}` | Caller job status; catches otherwise unrecorded failure or cancellation. |

`success` becomes **passed**, `failure` becomes **failed**, and `cancelled` stays **cancelled**. A skipped step becomes **blocked** after an earlier recorded failure; otherwise it stays **skipped**. Specify `checks` in execution order for predictable blocked-step classification; otherwise order follows the supplied JSON. Failures outside the selected checks do not infer blocked checks.

A nonempty `steps.<id>.outputs.check_result` overrides the outcome, including an explicit `skipped`. Supported overrides are `passed`, `failed`, `warning`, `skipped`, `blocked`, `cancelled`, and the aliases `success` and `failure`. Unknown overrides emit a warning annotation and fall back to the native outcome. Ordinary outputs named `result` are ignored. The native `outcome` is used even with step-level `continue-on-error`.

If `job_status` is `failure` and no recorded check is failed, recording adds a failed synthetic `(job)` check. This catches setup failures, excluded failures, and failed jobs whose recorded failure was overridden to warning. If `job_status` is `cancelled` and no recorded check is failed or cancelled, the synthetic check is cancelled. Its internal id cannot collide with a real step named `job`.

Labels must be unique across the workflow run. They are sanitized into safe artifact names with a hash suffix; artifacts are named `check-report-<sanitized label>` and contain a uniquely named JSON file. Artifacts are retained for one day. Uploads use `overwrite: true`: duplicate labels replace each other, including reruns of the same matrix cell. Include job identity and matrix coordinates or an index in each label.

## Usage

See the [shared workflow example](../check-report-render/README.md#usage). Configure the renderer's `expected` input to detect missing uploads. Fail-fast and cancellation can prevent recording even with `if: always()`.

For advisory failures, set `check_result=warning` and use step-level `continue-on-error: true`. Without it, a failed job still gains a failed synthetic check when no recorded check is failed.

## Large steps contexts

Linux runners limit a single environment variable to 128 KiB. Large `${{ toJSON(steps) }}` values can exceed that limit before Node starts. Pass a smaller JSON object containing only the selected steps, with only `outcome` and `outputs.check_result` when other outputs are large. Setting `checks` alone does not shrink the JSON transported through the environment.

Run `npm test` in this folder for the Jest specs.
