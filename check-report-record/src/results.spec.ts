import { parseSteps, recordResults, sanitiseLabel, status } from './results';

const step = (outcome: string, override?: unknown) => ({ outcome, conclusion: 'success', outputs: { check_result: override } });

describe('status', () => {
  it('returns display statuses and normalizes aliases', () => {
    for (const value of ['passed', 'failed', 'warning', 'skipped', 'blocked', 'cancelled']) expect(status(value)).toBe(value);
    expect(status('success')).toBe('passed');
    expect(status('failure')).toBe('failed');
  });

  it('throws a clear error for unknown or non-string statuses', () => {
    for (const value of ['typo', '', null, {}, 1]) expect(() => status(value)).toThrow('Unknown check result');
  });
});

describe('sanitiseLabel', () => {
  it('returns safe, bounded, deterministic and collision-resistant artifact slugs', () => {
    const label = 'Magento 2.4.8-p3 / PHP 8.4\\:*?"<>|\n';
    expect(sanitiseLabel(label)).toMatch(/^[a-zA-Z0-9._-]+$/);
    expect(sanitiseLabel(label)).toBe(sanitiseLabel(label));
    expect(sanitiseLabel('a/b')).not.toBe(sanitiseLabel('a b'));
    expect(sanitiseLabel('a'.repeat(1000)).length).toBeLessThanOrEqual(113);
    expect(sanitiseLabel('///')).toMatch(/^result-/);
    expect(sanitiseLabel(`${'a'.repeat(99)} / trailing`)).toMatch(new RegExp(`^${'a'.repeat(99)}-[a-f0-9]{12}$`));
  });
});

describe('recordResults', () => {
  it('returns native outcomes even when conclusions are successful', () => {
    expect(recordResults('PHP', { unit: step('failure') })).toEqual({ schema: 1, label: 'PHP', checks: [{ check: 'unit', status: 'failed' }] });
  });

  it('returns skipped before failure and blocked after recorded failure', () => {
    expect(recordResults('PHP', { optional: step('skipped'), install: step('failure'), compile: step('skipped') }).checks.map(check => check.status))
      .toEqual(['skipped', 'failed', 'blocked']);
  });

  it('returns a warning override without blocking a later skipped step', () => {
    expect(recordResults('PHP', { unit: step('failure', 'warning'), optional: step('skipped') }).checks.map(check => check.status))
      .toEqual(['warning', 'skipped']);
  });

  it('returns explicit skipped overrides and falls back from empty overrides', () => {
    expect(recordResults('PHP', { install: step('failure', ''), unit: step('skipped', 'skipped') }).checks.map(check => check.status))
      .toEqual(['failed', 'skipped']);
  });

  it('returns selected checks once in input order without inferring unrelated failures', () => {
    const steps = { later: step('skipped'), unrelated: step('failure'), earlier: step('failure') };
    expect(recordResults('PHP', steps, ' earlier, later,earlier ').checks.map(check => check.status)).toEqual(['failed', 'blocked']);
    expect(recordResults('PHP', steps, 'later').checks).toEqual([{ check: 'later', status: 'skipped' }]);
  });

  it('returns all step ids when checks contains only separators or whitespace', () => {
    const steps = { validate: step('success'), unit: step('success') };
    for (const checks of ['', ' ', ',', ', ,']) expect(recordResults('PHP', steps, checks).checks.map(check => check.check)).toEqual(['validate', 'unit']);
  });

  it('returns overrides only from check_result and ignores unrelated result outputs', () => {
    expect(recordResults('PHP', {
      semver: { ...step('success'), outputs: { result: '-1' } },
      script: { ...step('failure'), outputs: { result: 'warning' } }, unit: step('success', 'warning'),
    }).checks.map(check => check.status)).toEqual(['passed', 'failed', 'warning']);
  });

  it('returns native and blocked statuses while warning about unknown overrides', () => {
    const warnings: string[] = [];
    const result = recordResults('PHP', { install: step('failure', 'typo'), unit: step('skipped', 'unknown'), compile: step('success', { toString: 1 }) }, '', 'success', message => warnings.push(message));
    expect(result.checks.map(check => check.status)).toEqual(['failed', 'blocked', 'passed']);
    expect(warnings).toEqual(['install', 'unit', 'compile'].map(id => `Unknown check_result for step ${id}; using its outcome`));
  });

  it('returns results without implicit console side effects', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => { throw new Error('Unexpected console warning'); });
    const log = jest.spyOn(console, 'log').mockImplementation(() => { throw new Error('Unexpected console output'); });
    try {
      expect(recordResults('PHP', { unit: step('success', 'unknown') }).checks).toEqual([{ check: 'unit', status: 'passed' }]);
    } finally {
      warn.mockRestore();
      log.mockRestore();
    }
  });

  it('returns a synthetic failure for excluded or overridden failures without duplicating recorded failure', () => {
    expect(recordResults('PHP', { setup: step('failure'), unit: step('skipped') }, 'unit', 'failure').checks)
      .toEqual([{ check: 'unit', status: 'skipped' }, { check: '(job)', status: 'failed' }]);
    expect(recordResults('PHP', { unit: step('failure', 'warning') }, '', 'failure').checks)
      .toEqual([{ check: 'unit', status: 'warning' }, { check: '(job)', status: 'failed' }]);
    expect(recordResults('PHP', { unit: step('failure') }, '', 'failure').checks).toEqual([{ check: 'unit', status: 'failed' }]);
    expect(recordResults('PHP', { job: step('success') }, '', 'failure').checks)
      .toEqual([{ check: 'job', status: 'passed' }, { check: '(job)', status: 'failed' }]);
  });

  it('returns synthetic cancellation only without recorded failure or cancellation', () => {
    for (const outcome of ['success', 'skipped']) {
      expect(recordResults('PHP', { unit: step(outcome) }, '', 'cancelled').checks)
        .toEqual([{ check: 'unit', status: outcome === 'success' ? 'passed' : 'skipped' }, { check: '(job)', status: 'cancelled' }]);
    }
    for (const outcome of ['failure', 'cancelled']) {
      expect(recordResults('PHP', { unit: step(outcome) }, '', 'cancelled').checks)
        .toEqual([{ check: 'unit', status: outcome === 'failure' ? 'failed' : 'cancelled' }]);
    }
  });

  it('throws clear errors for empty labels, invalid steps, unknown ids and malformed step entries', () => {
    for (const label of ['', ' ', null]) expect(() => recordResults(label, {})).toThrow('Recording requires a label');
    for (const steps of [null, [], 'steps']) expect(() => recordResults('PHP', steps)).toThrow('steps must be a JSON object');
    expect(() => recordResults('PHP', {}, 'typo')).toThrow('Unknown step id in checks: typo');
    for (const entry of [null, [], 'success', 1]) expect(() => recordResults('PHP', { unit: entry })).toThrow('Step unit must be a JSON object');
  });
});

describe('parseSteps', () => {
  it('returns a parsed steps object', () => {
    expect(parseSteps('{"unit":{"outcome":"success"}}')).toEqual({ unit: { outcome: 'success' } });
    expect(parseSteps('{}')).toEqual({});
  });

  it('throws the same clear error for invalid JSON and non-object input', () => {
    for (const text of ['{', '', 'null', '[]', '1', '"steps"']) expect(() => parseSteps(text)).toThrow('steps must be a JSON object');
  });
});
