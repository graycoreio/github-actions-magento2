import * as core from '@actions/core';
import * as exec from '@actions/exec';
import { buildMagentoCommands, resolveContainerPath } from './build-command';

const run = async (): Promise<void> => {
    const containerId = core.getInput('container_id').trim();
    const path = core.getInput('path') || '.';
    const commands = buildMagentoCommands(core.getInput('command', { required: true }));
    const containerPath = containerId ? resolveContainerPath(path, process.env.GITHUB_WORKSPACE || '') : '';

    for (const args of commands) {
        if (containerId) {
            await exec.exec('docker', ['exec', '-w', containerPath, containerId, 'php', ...args]);
        } else {
            await exec.exec('php', args, { cwd: path });
        }
    }
};

run().catch(error => core.setFailed((error as Error).message));
