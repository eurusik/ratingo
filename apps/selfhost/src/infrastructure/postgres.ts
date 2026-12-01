import { type ChildProcess } from 'node:child_process';
import { readdir, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { LOOPBACK, POSTGRES_DATABASE, POSTGRES_PORT, POSTGRES_USER } from '../domain/runtime';

import { captureOutput, type ProcessSpec, runToCompletion } from './command';
import { giveTo, isMissing, OWNER_ONLY_FILE, pathExists } from './files';
import { type Logger } from './json-logger';
import { type ImageLayout } from './layout';
import { type ServiceAccount } from './service-account';
import { commandSucceeds, type Probe } from './readiness';

const MAINTENANCE_DATABASE = 'postgres';
const VERSION_FILE = 'PG_VERSION';
const INITIALIZING_SUFFIX = '.initializing';
const SERVER_VERSION_PATTERN = /\(PostgreSQL\) (\d+)/;

export class PostgresVersionMismatchError extends Error {
  constructor(dataDir: string, dataMajor: string, serverMajor: string) {
    super(
      `${dataDir} holds a Postgres ${dataMajor} database, but this image runs Postgres ${serverMajor}. ` +
        `Start the previous image, dump the data with pg_dump, and restore it into a fresh /data.`,
    );
    this.name = 'PostgresVersionMismatchError';
  }
}

export class UnexpectedPostgresFilesError extends Error {
  constructor(dataDir: string) {
    super(
      `${dataDir} has files but no ${VERSION_FILE}, so it is not a Postgres data directory. ` +
        `Move them away or mount an empty /data.`,
    );
    this.name = 'UnexpectedPostgresFilesError';
  }
}

const removeEmptyDir = async (dir: string): Promise<void> => {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch (error) {
    if (isMissing(error)) return;
    throw error;
  }
  if (entries.length > 0) throw new UnexpectedPostgresFilesError(dir);
  await rmdir(dir);
};

export const isPostgresInitialized = (layout: ImageLayout): Promise<boolean> =>
  pathExists(join(layout.postgresDataDir, VERSION_FILE));

export const initPostgres = async (
  layout: ImageLayout,
  account: ServiceAccount,
  password: string,
  logger: Logger,
  onSpawn: (child: ChildProcess) => void,
): Promise<void> => {
  const target = layout.postgresDataDir;
  const staging = `${target}${INITIALIZING_SUFFIX}`;
  const passwordFile = join(layout.postgresSocketDir, 'ratingo-initdb-password');

  await rm(staging, { recursive: true, force: true });
  await removeEmptyDir(target);
  await writeFile(passwordFile, password, { mode: OWNER_ONLY_FILE });
  await giveTo(account, passwordFile);
  try {
    await runToCompletion(
      {
        name: 'initdb',
        command: 'initdb',
        args: [
          '-D',
          staging,
          '-U',
          POSTGRES_USER,
          `--pwfile=${passwordFile}`,
          '--auth-host=scram-sha-256',
          '--auth-local=trust',
          '--encoding=UTF8',
          '--locale=C.UTF-8',
          '--locale-provider=builtin',
          '--builtin-locale=C.UTF-8',
        ],
        ...account,
      },
      onSpawn,
    );
  } finally {
    await rm(passwordFile, { force: true });
  }
  await rename(staging, target);
  logger.info('postgres.initialized', { data_dir: target });
};

export const assertPostgresVersion = async (layout: ImageLayout): Promise<void> => {
  const dataMajor = (await readFile(join(layout.postgresDataDir, VERSION_FILE), 'utf8')).trim();
  const serverVersion = await captureOutput({
    name: 'postgres --version',
    command: 'postgres',
    args: ['--version'],
  });
  const serverMajor = SERVER_VERSION_PATTERN.exec(serverVersion)?.[1] ?? serverVersion;
  if (dataMajor !== serverMajor) {
    throw new PostgresVersionMismatchError(layout.postgresDataDir, dataMajor, serverMajor);
  }
};

export const postgresProcess = (layout: ImageLayout, account: ServiceAccount): ProcessSpec => ({
  name: 'postgres',
  command: 'postgres',
  args: [
    '-D',
    layout.postgresDataDir,
    '-c',
    `listen_addresses=${LOOPBACK}`,
    '-c',
    `port=${POSTGRES_PORT}`,
    '-c',
    `unix_socket_directories=${layout.postgresSocketDir}`,
  ],
  stopSignal: 'SIGINT',
  ...account,
});

export const connectionArgs = (layout: ImageLayout, database = MAINTENANCE_DATABASE) => [
  '-h',
  layout.postgresSocketDir,
  '-p',
  String(POSTGRES_PORT),
  '-U',
  POSTGRES_USER,
  '-d',
  database,
];

export const postgresReady = (layout: ImageLayout): Probe =>
  commandSucceeds('pg_isready', connectionArgs(layout));

export const queryScalar = (
  layout: ImageLayout,
  account: ServiceAccount,
  sql: string,
  database = MAINTENANCE_DATABASE,
): Promise<string> =>
  captureOutput({
    name: 'psql',
    command: 'psql',
    args: [...connectionArgs(layout, database), '-tAc', sql],
    ...account,
  });

export const ensureDatabase = async (
  layout: ImageLayout,
  account: ServiceAccount,
  logger: Logger,
): Promise<void> => {
  const found = await queryScalar(
    layout,
    account,
    `SELECT 1 FROM pg_database WHERE datname = '${POSTGRES_DATABASE}'`,
  );
  if (found === '1') return;
  await queryScalar(layout, account, `CREATE DATABASE "${POSTGRES_DATABASE}"`);
  logger.info('postgres.database_created', { database: POSTGRES_DATABASE });
};
