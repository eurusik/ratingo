import { BackupNotLocated, RefusedByRatingo, type RunningRatingo } from '../application/ports';
import { type RestoreOutcome, type RunningPhase } from '../domain/install';

import { tellingLineOf } from './docker-output';
import { type Finished, mustSucceed, type RunDocker } from './docker-process';
import { backupNameFor, fileNameOf } from './host-paths';
import { isSetupStatus, restoreOutcomeIn, setupCodeIn } from './launcher-output';
import { BACKUPS_DIR, INSIDE_COMMAND, INSIDE_ORIGIN } from './ratingo-image';

const PROBE = ['wget', '-q', '-T', '5', '-O'];
const HEALTH_PROBE = [...PROBE, '/dev/null', `${INSIDE_ORIGIN}/api/health`];
const SETUP_PROBE = [...PROBE, '-', `${INSIDE_ORIGIN}/setup/status`];
const FIND_COMMAND = ['sh', '-c', `command -v ${INSIDE_COMMAND}`];
const STARTED_AT = ['inspect', '--type', 'container', '--format', '{{.State.StartedAt}}'];
const SETUP_CODE_LOG_LINES = '2000';

const refusalIn = ({ stderr, stdout }: Finished): RefusedByRatingo =>
  new RefusedByRatingo(tellingLineOf(stderr.trim() === '' ? stdout : stderr));

export class DockerRatingo implements RunningRatingo {
  constructor(private readonly run: RunDocker) {}

  async phase(name: string): Promise<RunningPhase> {
    if ((await this.probe(name, HEALTH_PROBE)).exitCode === 0) return 'ready';
    const setup = await this.probe(name, SETUP_PROBE);
    return setup.exitCode === 0 && isSetupStatus(setup.stdout) ? 'needs-setup' : 'starting';
  }

  async setupCode(name: string): Promise<string | null> {
    return setupCodeIn(await this.logs(name, ['--tail', SETUP_CODE_LOG_LINES]));
  }

  async handlesBackups(name: string): Promise<boolean> {
    return (await this.probe(name, FIND_COMMAND)).exitCode === 0;
  }

  async saveBackupTo(name: string, hostFolder: string): Promise<string> {
    const saved = await this.run(['exec', name, INSIDE_COMMAND, 'backup', '--quiet']);
    if (saved.exitCode !== 0) throw refusalIn(saved);
    const insidePath = tellingLineOf(saved.stdout);
    if (!insidePath.startsWith(`${BACKUPS_DIR}/`)) throw new BackupNotLocated();
    await mustSucceed(this.run, ['cp', `${name}:${insidePath}`, hostFolder]);
    return fileNameOf(insidePath);
  }

  async askToRestore(name: string, hostFile: string): Promise<void> {
    const backupName = backupNameFor(hostFile);
    await mustSucceed(this.run, ['exec', name, 'mkdir', '-p', BACKUPS_DIR]);
    await mustSucceed(this.run, ['cp', hostFile, `${name}:${BACKUPS_DIR}/${backupName}`]);
    const asked = await this.run(['exec', name, INSIDE_COMMAND, 'restore', backupName]);
    if (asked.exitCode !== 0) throw refusalIn(asked);
  }

  async restoreOutcomeOfThisRun(name: string): Promise<RestoreOutcome> {
    const startedAt = (await mustSucceed(this.run, [...STARTED_AT, name])).trim();
    return restoreOutcomeIn(await this.logs(name, ['--since', startedAt]));
  }

  async copyBackupTo(name: string, backupName: string, hostFolder: string): Promise<void> {
    await mustSucceed(this.run, ['cp', `${name}:${BACKUPS_DIR}/${backupName}`, hostFolder]);
  }

  private probe(name: string, command: readonly string[]): Promise<Finished> {
    return this.run(['exec', name, ...command], { abortable: true });
  }

  private async logs(name: string, window: readonly string[]): Promise<string> {
    const finished = await this.run(['logs', ...window, name], { abortable: true });
    return `${finished.stdout}\n${finished.stderr}`;
  }
}
