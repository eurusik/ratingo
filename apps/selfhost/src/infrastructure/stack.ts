import { type ChildProcess } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { applyRequestedRestore } from '../application/restore-backup';
import { backUpBeforeMigrations, takeNightlyBackupIfDue } from '../application/take-backup';
import { type BackupSettings, UPDATE_BACKUP_ENV } from '../domain/backup';
import { API_PORT, LOOPBACK, PUBLIC_PORT } from '../domain/runtime';
import { type SelfhostSettings } from '../domain/settings';

import { BackupSchedule, logTakenBackup } from './backup-schedule';
import { type Backups, backupsIn } from './backups';
import { type ProcessSpec, runToCompletion } from './command';
import { type Logger } from './json-logger';
import { type ImageLayout } from './layout';
import {
  assertPostgresVersion,
  ensureDatabase,
  initPostgres,
  isPostgresInitialized,
  postgresProcess,
  postgresReady,
} from './postgres';
import { httpOk, StartAbortedError, waitUntilReady } from './readiness';
import { redisProcess, redisReady } from './redis';
import { type ServiceAccount } from './service-account';
import {
  buildApiEnvironment,
  buildMigrationEnvironment,
  buildSiteEnvironment,
} from './service-environment';
import { applySiteUrl } from './site-url-patcher';
import { SupervisedProcess } from './supervised-process';

const POSTGRES_READY_TIMEOUT_MS = 120_000;
const REDIS_READY_TIMEOUT_MS = 60_000;
const API_READY_TIMEOUT_MS = 600_000;
const SITE_READY_TIMEOUT_MS = 180_000;
const DATA_DIR_MODE = 0o700;
const HEALTH_PATH = '/api/health';

const SERVICE = { POSTGRES: 'postgres', REDIS: 'redis', API: 'api', SITE: 'site' } as const;
const FRONT_SERVICES = [SERVICE.SITE, SERVICE.API];
const DATA_SERVICES = [SERVICE.REDIS, SERVICE.POSTGRES];

const exited = (child: ChildProcess): Promise<void> =>
  child.exitCode !== null || child.signalCode !== null
    ? Promise.resolve()
    : new Promise((resolve) => child.once('exit', () => resolve()));

export class Stack {
  private readonly services = new Map<string, SupervisedProcess>();
  private readonly aborter = new AbortController();
  private runningCommand: ChildProcess | null = null;
  private readonly backups: Backups;
  private readonly nightlyBackups: BackupSchedule;

  constructor(
    private readonly layout: ImageLayout,
    private readonly account: ServiceAccount,
    private readonly logger: Logger,
    private readonly backupSettings: BackupSettings,
  ) {
    this.backups = backupsIn(layout, account, backupSettings.retention, (child) =>
      this.rememberRunningCommand(child),
    );
    this.nightlyBackups = new BackupSchedule(() => takeNightlyBackupIfDue(this.backups), logger);
  }

  async start(settings: SelfhostSettings, freePublicPort: () => Promise<void>): Promise<void> {
    try {
      await this.unlessAborted(() => this.prepareDataDirs());
      await this.unlessAborted(() =>
        applySiteUrl(
          { buildDir: this.layout.siteBuildDir, originalsDir: this.layout.siteOriginalsDir },
          settings.siteUrl,
          this.account,
          this.logger,
        ),
      );
      await this.unlessAborted(() => this.startPostgres(settings.secrets.POSTGRES_PASSWORD));
      await this.unlessAborted(() => this.startRedis());
      await this.unlessAborted(() => this.restoreIfRequested());
      await this.unlessAborted(() => this.backUpBeforeUpdate());
      await this.unlessAborted(() => this.migrate(settings));
      await this.unlessAborted(() => this.startApi(settings));
      await this.unlessAborted(freePublicPort);
      await this.unlessAborted(() => this.startSite(settings));
    } catch (error) {
      if (this.aborter.signal.aborted) throw new StartAbortedError('the stack');
      throw error;
    }
    this.logger.info('stack.ready', { site_url: settings.siteUrl });
    this.nightlyBackups.start();
  }

  async stop(): Promise<void> {
    this.aborter.abort();
    this.nightlyBackups.stop();
    const command = this.runningCommand;
    if (command) {
      command.kill('SIGTERM');
      await exited(command);
    }
    await this.stopServices(FRONT_SERVICES);
    await this.stopServices(DATA_SERVICES);
  }

  private async unlessAborted(run: () => Promise<void>): Promise<void> {
    if (this.aborter.signal.aborted) throw new StartAbortedError('the next start step');
    await run();
  }

  private async stopServices(names: readonly string[]): Promise<void> {
    await Promise.all(names.map((name) => this.services.get(name)?.stop()));
  }

  private launch(spec: ProcessSpec): void {
    if (this.aborter.signal.aborted) throw new StartAbortedError(spec.name);
    const service = new SupervisedProcess(spec, this.logger);
    this.services.set(spec.name, service);
    service.start();
  }

  private rememberRunningCommand = (child: ChildProcess): void => {
    this.runningCommand = child;
    child.once('exit', () => {
      if (this.runningCommand === child) this.runningCommand = null;
    });
  };

  private async prepareDataDirs(): Promise<void> {
    const { dataDir, redisDataDir } = this.layout;
    await mkdir(dataDir, { recursive: true, mode: DATA_DIR_MODE });
    await mkdir(redisDataDir, { recursive: true, mode: DATA_DIR_MODE });
    await this.giveDataToServiceAccount();
    await this.backups.archive.discardUnfinished();
  }

  private async giveDataToServiceAccount(): Promise<void> {
    const { uid, gid } = this.account;
    if (uid === undefined) return;
    await runToCompletion(
      {
        name: 'chown',
        command: 'find',
        args: [
          this.layout.dataDir,
          '!',
          '-user',
          String(uid),
          '-exec',
          'chown',
          `${uid}:${gid ?? uid}`,
          '{}',
          '+',
        ],
      },
      this.rememberRunningCommand,
    );
  }

  private async startPostgres(password: string): Promise<void> {
    if (!(await isPostgresInitialized(this.layout))) {
      await initPostgres(
        this.layout,
        this.account,
        password,
        this.logger,
        this.rememberRunningCommand,
      );
    }
    await assertPostgresVersion(this.layout);
    this.launch(postgresProcess(this.layout, this.account));
    await waitUntilReady(
      SERVICE.POSTGRES,
      postgresReady(this.layout),
      POSTGRES_READY_TIMEOUT_MS,
      this.aborter.signal,
    );
    if (await this.backups.database.recoverInterruptedReplace()) {
      this.logger.warn('restore.interrupted_swap_undone', {
        hint: 'A restore stopped halfway. The data from before it is back in place',
      });
    }
    await ensureDatabase(this.layout, this.account, this.logger);
  }

  private async startRedis(): Promise<void> {
    this.launch(redisProcess(this.layout, this.account));
    await waitUntilReady(SERVICE.REDIS, redisReady(), REDIS_READY_TIMEOUT_MS, this.aborter.signal);
  }

  private async restoreIfRequested(): Promise<void> {
    let outcome;
    try {
      outcome = await applyRequestedRestore(this.backups);
    } catch (error) {
      if (this.aborter.signal.aborted) throw error;
      await this.backups.requests.clear();
      await this.backups.database.recoverInterruptedReplace();
      this.logger.error('restore.failed', error, {
        hint: 'The data from before the restore is still in place. Run the restore command again to retry',
      });
      return;
    }
    if (outcome.status === 'missing') {
      this.logger.warn('restore.backup_missing', { backup: outcome.requested });
    }
    if (outcome.status === 'restored') {
      this.logger.info('restore.applied', {
        backup: outcome.from.name,
        previous_data: outcome.previous?.name,
      });
    }
  }

  private async backUpBeforeUpdate(): Promise<void> {
    if (!this.backupSettings.backsUpBeforeUpdate) return;
    try {
      const taken = await backUpBeforeMigrations(this.backups, this.backups.migrations);
      if (taken) logTakenBackup(this.logger, taken);
    } catch (error) {
      if (!this.aborter.signal.aborted) {
        this.logger.error('backup.failed', error, {
          hint: `The update was not applied, so the data is untouched. Free space in ${this.layout.backupsDir}, or start once with ${UPDATE_BACKUP_ENV}=off to update without a backup`,
        });
      }
      throw error;
    }
  }

  private async migrate(settings: SelfhostSettings): Promise<void> {
    await runToCompletion(
      {
        name: 'migrate',
        command: join(this.layout.apiRootDir, 'node_modules', '.bin', 'drizzle-kit'),
        args: ['migrate'],
        cwd: this.layout.apiDir,
        env: buildMigrationEnvironment(settings),
        ...this.account,
      },
      this.rememberRunningCommand,
    );
    this.logger.info('database.migrated');
  }

  private async startApi(settings: SelfhostSettings): Promise<void> {
    this.launch({
      name: SERVICE.API,
      command: 'node',
      args: [this.layout.apiEntry],
      cwd: this.layout.apiDir,
      env: buildApiEnvironment(settings, this.layout.uploadsDir),
      ...this.account,
    });
    await waitUntilReady(
      SERVICE.API,
      httpOk(`http://${LOOPBACK}:${API_PORT}${HEALTH_PATH}`),
      API_READY_TIMEOUT_MS,
      this.aborter.signal,
    );
  }

  private async startSite(settings: SelfhostSettings): Promise<void> {
    this.launch({
      name: SERVICE.SITE,
      command: 'node',
      args: [this.layout.siteEntry],
      cwd: this.layout.siteDir,
      env: buildSiteEnvironment(settings),
      ...this.account,
    });
    await waitUntilReady(
      SERVICE.SITE,
      httpOk(`http://${LOOPBACK}:${PUBLIC_PORT}${HEALTH_PATH}`),
      SITE_READY_TIMEOUT_MS,
      this.aborter.signal,
    );
  }
}
