import { randomBytes } from 'node:crypto';

import { type SetupPrompt } from './application/ports';
import { resolveSettings } from './application/resolve-settings';
import { backupSettingsFrom } from './domain/backup';
import { PUBLIC_PORT } from './domain/runtime';
import { SETUP_CODE_LENGTH, setupCodeFrom } from './domain/setup-code';
import { JsonLogger, type Logger } from './infrastructure/json-logger';
import { LauncherPage } from './infrastructure/launcher-page';
import { imageLayout } from './infrastructure/layout';
import { StartAbortedError } from './infrastructure/readiness';
import { serviceAccountFor } from './infrastructure/service-account';
import { SettingsFile } from './infrastructure/settings-file';
import { matchesSetupCode } from './infrastructure/setup-code-match';
import { Stack } from './infrastructure/stack';
import { loadStaticAssets } from './infrastructure/static-assets';
import { createTmdbKeyCheck } from './infrastructure/tmdb-key-check';

const createSetupPrompt =
  (page: LauncherPage, logger: Logger): SetupPrompt =>
  () => {
    const setupCode = setupCodeFrom(randomBytes(SETUP_CODE_LENGTH));
    logger.info('setup.code_issued', {
      port: PUBLIC_PORT,
      setup_code: setupCode,
      hint: 'Open this machine on the port above and enter the setup code',
    });
    return page.requestSetup({
      codeMatches: matchesSetupCode(setupCode),
      findTmdbKeyProblem: createTmdbKeyCheck(logger),
    });
  };

const installShutdownHandlers = (stack: Stack, page: LauncherPage, logger: Logger): void => {
  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('stack.stopping', { signal });
    Promise.all([page.close(), stack.stop()])
      .then(() => process.exit(0))
      .catch((error: unknown) => {
        logger.error('stack.stop_failed', error);
        process.exit(1);
      });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
};

async function main(logger: Logger): Promise<void> {
  const layout = imageLayout(process.env);
  const stack = new Stack(
    layout,
    serviceAccountFor(process.getuid?.(), process.env),
    logger,
    backupSettingsFrom(process.env),
  );
  const page = new LauncherPage(await loadStaticAssets(layout.setupPageDir), logger);
  installShutdownHandlers(stack, page, logger);
  await page.listen(PUBLIC_PORT);

  try {
    const { settings, source } = await resolveSettings({
      store: SettingsFile.inDataDir(layout.dataDir),
      env: process.env,
      randomHex: (bytes) => randomBytes(bytes).toString('hex'),
      requestSetup: createSetupPrompt(page, logger),
    });
    logger.info('settings.resolved', {
      source,
      site_url: settings.siteUrl,
      has_trakt: settings.traktClientId !== undefined,
      has_omdb: settings.omdbApiKey !== undefined,
      has_mdblist: settings.mdblistApiKey !== undefined,
    });
    await stack.start(settings, () => page.close());
  } catch (error) {
    if (error instanceof StartAbortedError) return;
    logger.error('stack.failed', error);
    await stack.stop().catch((stopError: unknown) => logger.error('stack.stop_failed', stopError));
    process.exit(1);
  }
}

const logger = new JsonLogger('launcher');
main(logger).catch((error: unknown) => {
  logger.error('launcher.crashed', error);
  process.exit(1);
});
