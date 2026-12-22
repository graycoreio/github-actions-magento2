import { createHash } from 'node:crypto';

export type CheckStatus = 'passed' | 'failed' | 'skipped' | 'blocked' | 'warning' | 'cancelled';
export interface CheckResult { check: string; status: CheckStatus }
export interface Result { schema: 1; label: string; checks: CheckResult[] }
interface Step { outcome?: unknown; outputs?: Record<string, unknown> }

const STATUSES: Record<string, CheckStatus> = {
  success: 'passed', passed: 'passed', failure: 'failed', failed: 'failed',
  skipped: 'skipped', blocked: 'blocked', warning: 'warning', cancelled: 'cancelled',
};

export function status(value: unknown): CheckStatus {
  if (typeof value !== 'string' || !Object.hasOwn(STATUSES, value)) {
    throw new Error(`Unknown check result: ${value}`);
  }
  return STATUSES[value];
}

export function sanitiseLabel(label: string): string {
  const slug = label.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 100).replace(/^-+|-+$/g, '') || 'result';
  const hash = createHash('sha256').update(label).digest('hex').slice(0, 12);
  return `${slug}-${hash}`;
}

export function parseSteps(text: string): Record<string, unknown> {
  try {
    const steps = JSON.parse(text);
    if (steps && typeof steps === 'object' && !Array.isArray(steps)) return steps;
  } catch {
    throw new Error('steps must be a JSON object');
  }
  throw new Error('steps must be a JSON object');
}

export function recordResults(label: unknown, steps: unknown, checks = '', jobStatus = 'success', warn: (message: string) => void = () => {}): Result {
  if (typeof label !== 'string' || !label.trim()) throw new Error('Recording requires a label');
  if (!steps || typeof steps !== 'object' || Array.isArray(steps)) throw new Error('steps must be a JSON object');
  const selected = [...new Set(checks.split(',').map((id) => id.trim()).filter(Boolean))];
  const ids = selected.length ? selected : Object.keys(steps);
  let earlierFailure = false;
  const recorded: CheckResult[] = ids.map((id) => {
    if (!Object.hasOwn(steps, id)) throw new Error(`Unknown step id in checks: ${id}`);
    const step = (steps as Record<string, Step>)[id];
    if (!step || typeof step !== 'object' || Array.isArray(step)) throw new Error(`Step ${id} must be a JSON object`);
    const override = step.outputs?.check_result;
    const hasOverride = typeof override === 'string' && Object.hasOwn(STATUSES, override);
    if (override !== undefined && override !== '' && !hasOverride) {
      warn(`Unknown check_result for step ${id}; using its outcome`);
    }
    let result = status(hasOverride ? override : step.outcome);
    if (result === 'skipped' && earlierFailure && !hasOverride) result = 'blocked';
    if (result === 'failed' || result === 'blocked') earlierFailure = true;
    return { check: id, status: result };
  });
  if (jobStatus === 'failure' && !recorded.some((check) => check.status === 'failed')) {
    recorded.push({ check: '(job)', status: 'failed' });
  } else if (jobStatus === 'cancelled' && !recorded.some((check) => ['failed', 'cancelled'].includes(check.status))) {
    recorded.push({ check: '(job)', status: 'cancelled' });
  }
  return { schema: 1, label, checks: recorded };
}
