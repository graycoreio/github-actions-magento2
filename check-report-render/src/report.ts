import { status, Result, CheckStatus } from '../../check-report-record/src/results';

export interface Report {
  columns: string[];
  rows: { label: string; outcomes: (CheckStatus | '')[]; failed: boolean }[];
  failedCount: number;
  expected: number;
  missingCount: number;
  status: 'passed' | 'failed';
}

const ICONS = { passed: '✅', failed: '❌', skipped: '➖', blocked: '⛔', warning: '⚠️', cancelled: '🚫' };

function inline(text: unknown): string {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/`/g, '&#96;').replace(/[\\[\]()!*_~|]/g, '\\$&')
    .replace(/\s+/g, ' ').trim();
}

function mergeColumns(results: Result[]): string[] {
  const positions = new Map<string, number>();
  const predecessors = new Map<string, Set<string>>();
  for (const result of results) {
    result.checks.forEach(({ check }, position) => {
      positions.set(check, Math.min(positions.get(check) ?? Infinity, position));
      if (!predecessors.has(check)) predecessors.set(check, new Set());
      if (position > 0) predecessors.get(check)!.add(result.checks[position - 1].check);
    });
  }
  const remaining = [...positions.keys()].sort((a, b) => positions.get(a)! - positions.get(b)!);
  const columns = [];
  while (remaining.length) {
    const next = remaining.findIndex((check) => predecessors.get(check)!.size === 0);
    // Conflicting orders across jobs have no single execution order; keep position order for ties.
    const [check] = remaining.splice(next < 0 ? 0 : next, 1);
    columns.push(check);
    for (const before of predecessors.values()) before.delete(check);
  }
  return [...columns.filter((check) => check !== '(job)'), ...columns.filter((check) => check === '(job)')];
}

export function buildReport(results: Result[], failOn = 'failure,blocked,cancelled', expected = ''): Report {
  expected = expected.trim();
  if (expected !== '' && (!/^\d+$/.test(expected) || !Number.isSafeInteger(Number(expected)))) {
    throw new Error('expected must be a non-negative integer');
  }
  const failing = new Set<CheckStatus | ''>(failOn.split(',').map((value) => value.trim()).filter(Boolean).map(status));
  const columns = mergeColumns(results);
  const rows = [...results].sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })).map((result) => {
    const outcomes = columns.map((id) => {
      const check = result.checks.find((candidate) => candidate.check === id);
      return check ? status(check.status) : (id === '(job)' ? '' : 'skipped');
    });
    return { label: result.label, outcomes, failed: outcomes.some((outcome) => failing.has(outcome)) };
  });
  const failedCount = rows.filter((row) => row.failed).length;
  const missingCount = Math.max(0, Number(expected) - rows.length);
  return { columns, rows, failedCount, expected: Number(expected), missingCount,
    status: rows.length === 0 || failedCount > 0 || missingCount > 0 ? 'failed' : 'passed' };
}

export function renderMarkdown(report: Report): string {
  const missing = report.missingCount > 0
    ? `\nMissing results: ${report.missingCount} of ${report.expected} expected rows were not uploaded.\n` : '';
  if (report.rows.length === 0) return `## ❌ Check report\n\nNo results were found. The check jobs did not upload any.\n${missing}`;
  const verdict = report.status === 'passed' ? `all ${report.rows.length} combinations passed`
    : report.failedCount === 0 && report.missingCount > 0
      ? `${report.missingCount} of ${report.expected} expected rows missing`
      : `${report.failedCount} of ${report.rows.length} combinations failed`;
  const lines = [`## ${ICONS[report.status]} Check report: ${verdict}`, '',
    `| Matrix cell | ${report.columns.length ? report.columns.map((id) => inline(id === '(job)' ? 'job status' : id)).join(' | ') : 'Result'} |`,
    `|---|${report.columns.length ? report.columns.map(() => ':---:').join('|') : ':---:'}|`];
  for (const row of report.rows) {
    lines.push(`| ${inline(row.label)} | ${row.outcomes.length ? row.outcomes.map((outcome) => outcome ? `${ICONS[outcome]} ${outcome}` : '').join(' | ') : '➖ no checks'} |`);
  }
  return `${lines.join('\n')}\n${missing}`;
}

export function parseResult(text: string, file: string): Result {
  const invalid = () => new Error(`Invalid check report: ${file}`);
  let result: Result;
  try {
    result = JSON.parse(text);
  } catch {
    throw invalid();
  }
  if (!result || typeof result !== 'object' || Array.isArray(result) || result.schema !== 1 ||
      typeof result.label !== 'string' || !Array.isArray(result.checks) ||
      result.checks.some((check) => !check || typeof check !== 'object' || Array.isArray(check) || typeof check.check !== 'string')) {
    throw invalid();
  }
  try {
    for (const check of result.checks) status(check.status);
  } catch {
    throw invalid();
  }
  return result;
}

export function assertDownload(outcome = ''): void {
  if (outcome && outcome !== 'success') {
    throw new Error(`Artifact download failed (${outcome}); results could not be collected`);
  }
}

export function failureReport(message: string): { result: 'failed'; rows: number; markdown: string } {
  return { result: 'failed', rows: 0,
    markdown: `## ❌ Check report\n\nCould not render results: ${inline(message)}\n` };
}
