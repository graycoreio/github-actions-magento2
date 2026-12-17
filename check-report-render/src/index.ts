import * as core from '@actions/core';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildReport, renderMarkdown, parseResult, assertDownload, failureReport } from './report';

function loadResults(directory: string) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).filter((file) => file.startsWith('check-report-') && file.endsWith('.json')).sort()
    .map((file) => parseResult(fs.readFileSync(path.join(directory, file), 'utf8'), file));
}

export const run = async (): Promise<void> => {
  try {
    assertDownload(process.env.REPORT_DOWNLOAD_OUTCOME);
    const report = buildReport(loadResults(process.env.RESULTS_DIRECTORY || ''),
      process.env.REPORT_FAIL_ON ?? 'failure,blocked,cancelled', process.env.REPORT_EXPECTED ?? '');
    await core.summary.addRaw(renderMarkdown(report)).write();
    core.setOutput('result', report.status);
    core.setOutput('rows', report.rows.length);
    if (report.status === 'failed') core.setFailed('Check report failed');
  } catch (error) {
    const failed = failureReport((error as Error).message);
    core.setOutput('result', failed.result);
    core.setOutput('rows', failed.rows);
    core.setFailed((error as Error).message);
    try {
      await core.summary.emptyBuffer().addRaw(failed.markdown).write();
    } catch (summaryError) {
      core.error(`Could not write summary: ${(summaryError as Error).message}`);
    }
  }
};

run();
