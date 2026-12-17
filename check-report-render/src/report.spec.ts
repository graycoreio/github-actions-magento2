import { assertDownload, buildReport, failureReport, parseResult, renderMarkdown } from './report';

type Result = Parameters<typeof buildReport>[0][number];
type Status = Result['checks'][number]['status'];
const row = (label: string, checks: Record<string, Status>): Result => ({ schema: 1, label,
  checks: Object.entries(checks).map(([check, status]) => ({ check, status })) });

describe('buildReport', () => {
  it('returns both passing rows and ordered check columns', () => {
    const report = buildReport(['PHP 8.3', 'PHP 8.4'].map(label => row(label, { validate: 'passed', unit: 'passed' })));
    expect(report.status).toBe('passed');
    expect(report.columns).toEqual(['validate', 'unit']);
    expect(report.rows).toHaveLength(2);
  });

  it('returns failed for default failure, blocked and cancelled statuses', () => {
    for (const status of ['failed', 'blocked', 'cancelled'] as Status[]) {
      const report = buildReport([row('PHP', { unit: status })]);
      expect(report.status).toBe('failed');
      expect(report.failedCount).toBe(1);
    }
  });

  it('returns passed for warnings by default and honors custom fail_on aliases', () => {
    expect(buildReport([row('PHP', { unit: 'warning' })]).status).toBe('passed');
    expect(buildReport([row('PHP', { unit: 'warning' })], 'failure,warning').status).toBe('failed');
    expect(buildReport([row('PHP', { unit: 'passed' })], 'success').status).toBe('failed');
    expect(buildReport([row('PHP', { unit: 'failed' })], 'failure').status).toBe('failed');
    expect(buildReport([row('PHP', { unit: 'cancelled' })], 'cancelled').status).toBe('failed');
    expect(buildReport([row('PHP', { unit: 'failed' })], 'warning').status).toBe('passed');
    expect(buildReport([row('PHP', { unit: 'failed' })], '').status).toBe('passed');
  });

  it('returns skipped for absent real checks and empty cells for absent synthetic job status', () => {
    const report = buildReport([row('PHP 8.3', { install: 'failed', '(job)': 'failed' }), row('PHP 8.4', { unit: 'passed' })]);
    expect(report.columns).toEqual(['install', 'unit', '(job)']);
    expect(report.rows[0].outcomes).toEqual(['failed', 'skipped', 'failed']);
    expect(report.rows[1].outcomes).toEqual(['skipped', 'passed', '']);
    expect(report.rows[1].failed).toBe(false);
    expect(buildReport([row('PHP 8.3', { unit: 'passed', job: 'passed' }), row('PHP 8.4', { unit: 'passed' })]).rows[1].outcomes)
      .toEqual(['passed', 'skipped']);
  });

  it('returns execution-ordered columns across partial check sets with job status always last', () => {
    const report = buildReport([
      row('PHP 8.3', { install: 'passed', unit: 'passed', '(job)': 'failed' }),
      row('PHP 8.4', { validate: 'passed', install: 'passed', compile: 'passed', unit: 'passed', extra: 'passed' }),
    ]);
    expect(report.columns).toEqual(['validate', 'install', 'compile', 'unit', 'extra', '(job)']);
    expect(report.rows[0].outcomes).toEqual(['skipped', 'passed', 'skipped', 'passed', 'skipped', 'failed']);
    expect(buildReport([row('short', { '(job)': 'failed' }), row('long', { first: 'passed', last: 'passed' })]).columns)
      .toEqual(['first', 'last', '(job)']);
  });

  it('returns deterministic columns for conflicting execution orders', () => {
    expect(buildReport([row('A', { one: 'passed', two: 'passed' }), row('B', { two: 'passed', one: 'passed' })]).columns)
      .toEqual(['one', 'two']);
  });

  it('returns numerically sorted labels', () => {
    expect(buildReport(['PHP 8.10', 'PHP 8.2', 'PHP 8.9'].map(label => row(label, { unit: 'passed' }))).rows.map(row => row.label))
      .toEqual(['PHP 8.2', 'PHP 8.9', 'PHP 8.10']);
  });

  it('returns failed for no results and missing rows even with no fail_on statuses', () => {
    expect(buildReport([]).status).toBe('failed');
    const results = [row('PHP', { unit: 'passed' })];
    expect(buildReport(results, '', '2')).toMatchObject({ status: 'failed', failedCount: 0, missingCount: 1 });
    for (const expected of ['', '0', '1', ' 1 ', ' \n ']) expect(buildReport(results, '', expected).status).toBe('passed');
    expect(buildReport([], '', '2').missingCount).toBe(2);
  });

  it('throws clear errors for invalid fail_on and expected inputs', () => {
    expect(() => buildReport([], 'typo')).toThrow('Unknown check result');
    for (const expected of ['-1', '1.5', 'no', '9007199254740992']) expect(() => buildReport([], '', expected)).toThrow('expected must be a non-negative integer');
  });
});

describe('renderMarkdown', () => {
  it('returns passing tables with both matrix rows', () => {
    const markdown = renderMarkdown(buildReport(['PHP 8.3', 'PHP 8.4'].map(label => row(label, { validate: 'passed', unit: 'passed' }))));
    expect(markdown).toContain('all 2 combinations passed');
    expect(markdown).toContain('| PHP 8.4 | ✅ passed | ✅ passed |');
  });

  it('returns the correct display text and icon for every status', () => {
    const markdown = renderMarkdown(buildReport([row('PHP', { unit: 'failed', compile: 'blocked', optional: 'skipped', advisory: 'warning', cancelled: 'cancelled' })]));
    for (const value of ['❌ failed', '⛔ blocked', '➖ skipped', '⚠️ warning', '🚫 cancelled']) expect(markdown).toContain(value);
    expect(markdown).toContain('1 of 1 combinations failed');
  });

  it('returns an accurate heading when only expected rows are missing', () => {
    const markdown = renderMarkdown(buildReport([row('PHP 8.3', { unit: 'passed' }), row('PHP 8.4', { unit: 'passed' })], '', '3'));
    expect(markdown).toContain('## ❌ Check report: 1 of 3 expected rows missing');
    expect(markdown).toContain('Missing results: 1 of 3 expected rows were not uploaded.');
    expect(markdown).not.toContain('0 of 2 combinations failed');
  });

  it('returns no-results text and the expected missing count for empty reports', () => {
    const markdown = renderMarkdown(buildReport([], '', '2'));
    expect(markdown).toContain('No results were found');
    expect(markdown).toContain('Missing results: 2 of 2 expected rows');
    expect(markdown).not.toContain('Artifact download failed');
  });

  it('returns escaped labels and check ids', () => {
    const markdown = renderMarkdown(buildReport([row('<script> | x\ny', { '<b>|`id`': 'passed' })]));
    expect(markdown).not.toMatch(/<script>|<b>/);
    expect(markdown).toContain('&lt;script&gt; \\| x y');
    expect(markdown).toContain('&lt;b&gt;\\|&#96;id&#96;');
  });

  it('returns escaped Markdown punctuation and HTML in the table', () => {
    const label = '[link](url)! *_~ <b> | `code` \\';
    const markdown = renderMarkdown(buildReport([row(label, { [label]: 'passed', '& " >': 'passed' })]));
    expect(markdown).toContain('\\[link\\]\\(url\\)\\! \\*\\_\\~ &lt;b&gt; \\| &#96;code&#96; \\\\');
    expect(markdown).toContain('&amp; &quot; &gt;');
  });

  it('returns job status last without colliding with a real job step', () => {
    const markdown = renderMarkdown(buildReport([row('PHP 8.3', { job: 'passed', '(job)': 'failed' }), row('PHP 8.4', { job: 'passed', extra: 'passed' })]));
    expect(markdown).toContain('| Matrix cell | job | extra | job status |');
    expect(markdown).toContain('| PHP 8.4 | ✅ passed | ✅ passed |  |');
    expect(markdown).not.toContain('(job)');
  });

  it('returns a no-checks cell for an empty row', () => {
    expect(renderMarkdown(buildReport([row('PHP', {})]))).toContain('| PHP | ➖ no checks |');
  });
});

describe('parseResult', () => {
  it('returns a valid stored result', () => {
    const result = row('PHP', { unit: 'passed' });
    expect(parseResult(JSON.stringify(result), 'check-report-row.json')).toEqual(result);
  });

  it('throws a filename-specific error for malformed JSON, shapes and check ids', () => {
    for (const data of ['{', 'null', '[]', '1', '{}', JSON.stringify({ schema: 1, label: 'PHP', checks: [null] }),
      JSON.stringify({ schema: 1, label: 'PHP', checks: [{ status: 'passed' }] }),
      JSON.stringify({ schema: 1, label: 'PHP', checks: [{ check: 1, status: 'passed' }] })]) {
      expect(() => parseResult(data, 'check-report-broken.json')).toThrow('Invalid check report: check-report-broken.json');
    }
  });

  it('throws a filename-specific error for invalid stored statuses', () => {
    expect(() => parseResult('{"schema":1,"label":"PHP","checks":[{"check":"unit","status":"typo"}]}', 'check-report-row.json'))
      .toThrow('Invalid check report: check-report-row.json');
  });
});

describe('assertDownload', () => {
  it('returns without error for a successful or unspecified download', () => {
    expect(assertDownload('success')).toBeUndefined();
    expect(assertDownload()).toBeUndefined();
  });

  it('throws a distinct error for failed or cancelled downloads', () => {
    for (const outcome of ['failure', 'cancelled']) expect(() => assertDownload(outcome)).toThrow(`Artifact download failed (${outcome})`);
  });
});

describe('failureReport', () => {
  it('returns failed and zero outputs with a distinct escaped error summary', () => {
    const report = failureReport('Artifact download failed (failure); <b>|\n');
    expect(report).toMatchObject({ result: 'failed', rows: 0 });
    expect(report.markdown).toContain('Artifact download failed');
    expect(report.markdown).toContain('&lt;b&gt;\\|');
    expect(report.markdown).not.toContain('No results were found');
  });
});
