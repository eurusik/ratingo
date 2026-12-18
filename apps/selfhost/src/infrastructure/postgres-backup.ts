import { type ChildProcess } from 'node:child_process';

import { type BackupDatabase, type MigrationState } from '../application/ports';
import { POSTGRES_DATABASE } from '../domain/runtime';

import { captureOutput, CommandFailedError, runToCompletion } from './command';
import { giveTo } from './files';
import { type ImageLayout } from './layout';
import { readJournalEntryCount } from './migrations-journal';
import { connectionArgs, queryScalar } from './postgres';
import { type ServiceAccount } from './service-account';

const STAGING_DATABASE = `${POSTGRES_DATABASE}_restoring`;
const REPLACED_DATABASE = `${POSTGRES_DATABASE}_replaced`;
const MIGRATIONS_TABLE = 'drizzle.__drizzle_migrations';

export class UnreadableBackupError extends Error {
  constructor(path: string, reason: string) {
    super(
      `Postgres could not read ${path}${reason ? ` (${reason})` : ''}. ` +
        `Use a file made by "ratingo backup" or by pg_dump in custom format.`,
    );
    this.name = 'UnreadableBackupError';
  }
}

export const CACHE_TABLES = ['entity_docs'] as const;

export const dumpFormatArgs = (path: string): string[] => [
  '--format=custom',
  ...CACHE_TABLES.map((table) => `--exclude-table-data=${table}`),
  `--file=${path}`,
];

export class PostgresBackupDatabase implements BackupDatabase, MigrationState {
  constructor(
    private readonly layout: ImageLayout,
    private readonly account: ServiceAccount,
    private readonly onSpawn: (child: ChildProcess) => void = () => undefined,
  ) {}

  dumpTo = (path: string): Promise<void> =>
    runToCompletion(
      {
        name: 'pg_dump',
        command: 'pg_dump',
        args: [...connectionArgs(this.layout, POSTGRES_DATABASE), ...dumpFormatArgs(path)],
        ...this.account,
      },
      this.onSpawn,
    );

  async assertReadable(path: string): Promise<void> {
    await giveTo(this.account, path);
    try {
      await captureOutput({
        name: 'pg_restore --list',
        command: 'pg_restore',
        args: ['--list', path],
        ...this.account,
      });
    } catch (error) {
      if (error instanceof CommandFailedError) throw new UnreadableBackupError(path, error.stderr);
      throw error;
    }
  }

  async hasTables(): Promise<boolean> {
    const count = await this.inDatabase(
      `SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    return Number(count) > 0;
  }

  async replaceWith(path: string): Promise<void> {
    await this.drop(STAGING_DATABASE);
    await this.inMaintenance(`CREATE DATABASE "${STAGING_DATABASE}"`);
    try {
      await this.restoreInto(STAGING_DATABASE, path);
    } catch (error) {
      await this.drop(STAGING_DATABASE);
      throw error;
    }
    await this.drop(REPLACED_DATABASE);
    await this.rename(POSTGRES_DATABASE, REPLACED_DATABASE);
    try {
      await this.rename(STAGING_DATABASE, POSTGRES_DATABASE);
    } catch (error) {
      await this.rename(REPLACED_DATABASE, POSTGRES_DATABASE);
      await this.drop(STAGING_DATABASE);
      throw error;
    }
    await this.drop(REPLACED_DATABASE);
  }

  async recoverInterruptedReplace(): Promise<boolean> {
    if (await this.exists(POSTGRES_DATABASE)) return false;
    if (!(await this.exists(REPLACED_DATABASE))) return false;
    await this.rename(REPLACED_DATABASE, POSTGRES_DATABASE);
    return true;
  }

  async applied(): Promise<number> {
    const table = await this.inDatabase(`SELECT to_regclass('${MIGRATIONS_TABLE}')`);
    if (table === '') return 0;
    return Number(await this.inDatabase(`SELECT count(*) FROM ${MIGRATIONS_TABLE}`));
  }

  available(): Promise<number> {
    return readJournalEntryCount(this.layout.migrationsJournal);
  }

  private restoreInto(database: string, path: string): Promise<void> {
    return runToCompletion(
      {
        name: 'pg_restore',
        command: 'pg_restore',
        args: [
          ...connectionArgs(this.layout, database),
          '--no-owner',
          '--no-privileges',
          '--exit-on-error',
          path,
        ],
        ...this.account,
      },
      this.onSpawn,
    );
  }

  private async exists(database: string): Promise<boolean> {
    const found = await this.inMaintenance(
      `SELECT 1 FROM pg_database WHERE datname = '${database}'`,
    );
    return found === '1';
  }

  private drop(database: string): Promise<string> {
    return this.inMaintenance(`DROP DATABASE IF EXISTS "${database}"`);
  }

  private rename(from: string, to: string): Promise<string> {
    return this.inMaintenance(`ALTER DATABASE "${from}" RENAME TO "${to}"`);
  }

  private inMaintenance(sql: string): Promise<string> {
    return queryScalar(this.layout, this.account, sql);
  }

  private inDatabase(sql: string): Promise<string> {
    return queryScalar(this.layout, this.account, sql, POSTGRES_DATABASE);
  }
}
