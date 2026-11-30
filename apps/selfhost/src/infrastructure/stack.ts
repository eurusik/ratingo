import { type ChildProcess } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { API_PORT, LOOPBACK, PUBLIC_PORT } from '../domain/runtime';
import { type SelfhostSettings } from '../domain/settings';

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

  constructor(
    private readonly layout: ImageLayout,
    private readonly account: ServiceAccount,
    private readonly logger: Logger,
  ) {}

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
      await this.unlessAborted(() => this.migrate(settings));
      await this.unlessAborted(() => this.startApi(settings));
      await this.unlessAborted(freePublicPort);
      await this.unlessAborted(() => this.startSite(settings));
    } catch (error) {
      if (this.aborter.signal.aborted) throw new StartAbortedError('the stack');
      throw error;
    }
    this.logger.info('stack.ready', { site_url: settings.siteUrl });
  }

  async stop(): Promise<void> {
    this.aborter.abort();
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
    await ensureDatabase(this.layout, this.account, this.logger);
  }

  private async startRedis(): Promise<void> {
    this.launch(redisProcess(this.layout, this.account));
    await waitUntilReady(SERVICE.REDIS, redisReady(), REDIS_READY_TIMEOUT_MS, this.aborter.signal);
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
      env: buildApiEnvironment(settings),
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
