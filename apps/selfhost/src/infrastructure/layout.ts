import { join } from 'node:path';

export interface ImageLayout {
  dataDir: string;
  postgresDataDir: string;
  redisDataDir: string;
  backupsDir: string;
  uploadsDir: string;
  restoreRequestFile: string;
  migrationsJournal: string;
  postgresSocketDir: string;
  apiRootDir: string;
  apiDir: string;
  apiEntry: string;
  siteEntry: string;
  siteDir: string;
  siteBuildDir: string;
  siteOriginalsDir: string;
  setupPageDir: string;
}

export const imageLayout = (env: NodeJS.ProcessEnv): ImageLayout => {
  const dataDir = env.RATINGO_DATA_DIR || '/data';
  const appDir = env.RATINGO_APP_DIR || '/app';
  const siteDir = join(appDir, 'site');
  const apiRootDir = join(appDir, 'api');
  const apiDir = join(apiRootDir, 'apps', 'api');
  return {
    dataDir,
    postgresDataDir: join(dataDir, 'postgres'),
    redisDataDir: join(dataDir, 'redis'),
    backupsDir: join(dataDir, 'backups'),
    uploadsDir: join(dataDir, 'uploads'),
    restoreRequestFile: join(dataDir, 'restore-request'),
    migrationsJournal: join(apiDir, 'drizzle_v2', 'meta', '_journal.json'),
    postgresSocketDir: '/tmp',
    apiRootDir,
    apiDir,
    apiEntry: 'dist/src/main.js',
    siteEntry: 'apps/storefront/server.js',
    siteDir,
    siteBuildDir: join(siteDir, 'apps', 'storefront', '.next'),
    siteOriginalsDir: join(appDir, 'site-originals'),
    setupPageDir: join(appDir, 'setup-page'),
  };
};
