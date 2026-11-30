import { join } from 'node:path';

export interface ImageLayout {
  dataDir: string;
  postgresDataDir: string;
  redisDataDir: string;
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
  return {
    dataDir,
    postgresDataDir: join(dataDir, 'postgres'),
    redisDataDir: join(dataDir, 'redis'),
    postgresSocketDir: '/tmp',
    apiRootDir,
    apiDir: join(apiRootDir, 'apps', 'api'),
    apiEntry: 'dist/src/main.js',
    siteEntry: 'apps/storefront/server.js',
    siteDir,
    siteBuildDir: join(siteDir, 'apps', 'storefront', '.next'),
    siteOriginalsDir: join(appDir, 'site-originals'),
    setupPageDir: join(appDir, 'setup-page'),
  };
};
