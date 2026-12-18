import * as core from '@actions/core';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseSteps, recordResults, sanitiseLabel } from './results';

export const run = (): void => {
  try {
    const result = recordResults(process.env.REPORT_LABEL, parseSteps(process.env.REPORT_STEPS ?? '{}'),
      process.env.REPORT_CHECKS, process.env.REPORT_JOB_STATUS, core.warning);
    const directory = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'check-report-'));
    const name = `check-report-${sanitiseLabel(result.label)}`;
    fs.writeFileSync(path.join(directory, `${name}.json`), `${JSON.stringify(result, null, 2)}\n`);
    core.setOutput('artifact_name', name);
    core.setOutput('directory', directory);
  } catch (error) {
    core.setFailed((error as Error).message);
  }
};

run();
