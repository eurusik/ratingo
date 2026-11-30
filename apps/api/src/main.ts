import './common/runtime/load-env';
import './telemetry/register';

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SwaggerModule } from '@nestjs/swagger';

import { createAppLogger } from './common/logging/app-logger';
import { getAppRole, runsHttp } from './common/runtime/app-role';
import { DevTiming } from './common/utils/dev-timing';
import { errorMessage } from './common/utils/error.utils';
import { configureHttpApp, createHttpAdapter } from './http-app.setup';
import { closeHttpOnSignals } from './http-shutdown';
import {
  applyStandardErrorResponses,
  buildSwaggerConfig,
  SWAGGER_DOCUMENT_OPTIONS,
} from './swagger.config';
import { registerHttpMetrics } from './telemetry/http-metrics';

const appLogger = createAppLogger();
Logger.overrideLogger(appLogger);

const logger = new Logger('Bootstrap');

/**
 * Entry point of the API application.
 * Initializes NestJS with Fastify adapter and sets up Swagger documentation.
 *
 * @returns {Promise<void>}
 */
async function bootstrap(): Promise<void> {
  const role = getAppRole();
  if (!runsHttp(role)) {
    throw new Error(
      `HTTP entrypoint cannot run with APP_ROLE=${role}; start dist/src/worker.js instead`,
    );
  }

  const { AppModule } = await import('./app.module');
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, createHttpAdapter(), {
    logger: appLogger,
  });

  registerHttpMetrics(app.getHttpAdapter().getInstance());

  await configureHttpApp(app);

  // Swagger Documentation Setup (shared config — see swagger.config.ts)
  const document = SwaggerModule.createDocument(
    app,
    buildSwaggerConfig(),
    SWAGGER_DOCUMENT_OPTIONS,
  );
  applyStandardErrorResponses(document);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: {
      docExpansion: 'none', // collapse all groups — the tag list is the navigation
      filter: true, // search box over tags/operations
      persistAuthorization: true, // keep the Bearer token across page reloads
      defaultModelsExpandDepth: 0, // hide the schemas wall at the bottom
    },
  });

  // Start server
  const port = process.env.PORT || 3001;
  await app.listen(port, process.env.API_LISTEN_HOST || '::');
  logger.log(`Application is running on: ${await app.getUrl()}`);
  closeHttpOnSignals(app, () => appLogger.flush());

  // Start event loop lag monitor (controlled by DevTiming)
  DevTiming.startEventLoopMonitor();
}

bootstrap().catch(async (error: unknown) => {
  logger.error(
    `Application failed to start: ${errorMessage(error)}`,
    error instanceof Error ? error.stack : undefined,
  );
  await appLogger.flush();
  process.exit(1);
});
