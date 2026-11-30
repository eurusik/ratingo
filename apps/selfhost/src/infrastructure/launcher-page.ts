import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { type AddressInfo } from 'node:net';

import { type SetupRequest } from '../application/ports';
import { SetupSession } from '../application/setup-session';
import { type SubmitSetupDeps } from '../application/submit-setup';
import { ALL_INTERFACES } from '../domain/runtime';
import { SETUP_REFUSAL, type SetupForm, type SetupProblem } from '../domain/setup-form';

import { CACHE, HTTP_STATUS, type HttpStatus, sendAsset, sendJson } from './http-responses';
import { type Logger } from './json-logger';
import { FormTooLargeError, MalformedFormError, readSetupForm } from './setup-form-reader';
import { type StaticAssets } from './static-assets';

export const SETUP_ROUTE = '/setup';
export const STATUS_ROUTE = '/setup/status';
export const CHECK_ROUTE = '/setup/check';
export const ASSETS_PREFIX = '/setup-assets/';
const API_PREFIX = '/api/';
const FILE_LIKE_PATH = /\.[a-z0-9]+$/i;

export const LAUNCHER_PHASE = { SETUP: 'setup', STARTING: 'starting' } as const;
export type LauncherPhase = (typeof LAUNCHER_PHASE)[keyof typeof LAUNCHER_PHASE];

const STATUS_OF_REFUSAL: Partial<Record<SetupProblem, HttpStatus>> = {
  [SETUP_REFUSAL.TOO_MANY_ATTEMPTS]: HTTP_STATUS.TOO_MANY_REQUESTS,
  [SETUP_REFUSAL.BUSY]: HTTP_STATUS.CONFLICT,
};

type FormHandler = (session: SetupSession, form: SetupForm) => Promise<SetupProblem | null>;

const FORM_ROUTES: Record<string, FormHandler> = {
  [SETUP_ROUTE]: (session, form) => session.submit(form),
  [CHECK_ROUTE]: (session, form) => session.check(form),
};

export class LauncherPage {
  private server: Server | null = null;
  private session: SetupSession | null = null;

  constructor(
    private readonly assets: StaticAssets,
    private readonly logger: Logger,
  ) {}

  get phase(): LauncherPhase {
    return this.session ? LAUNCHER_PHASE.SETUP : LAUNCHER_PHASE.STARTING;
  }

  listen(port: number): Promise<number> {
    return new Promise((resolve, reject) => {
      const server = createServer((request, response) => this.route(request, response));
      this.server = server;
      server.once('error', reject);
      server.listen(port, ALL_INTERFACES, () => {
        const actualPort = (server.address() as AddressInfo).port;
        this.logger.info('launcher_page.listening', { port: actualPort });
        resolve(actualPort);
      });
    });
  }

  requestSetup(deps: SubmitSetupDeps): Promise<SetupRequest> {
    return new Promise((resolve) => {
      this.session = new SetupSession(deps, (accepted) => {
        this.session = null;
        this.logger.info('setup.completed', { site_url: accepted.siteUrl });
        resolve(accepted);
      });
    });
  }

  close(): Promise<void> {
    const server = this.server;
    this.server = null;
    if (!server) return Promise.resolve();
    return new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }

  private route(request: IncomingMessage, response: ServerResponse): void {
    const path = (request.url ?? '/').split('?')[0];
    const formHandler = request.method === 'POST' ? FORM_ROUTES[path] : undefined;
    if (formHandler) {
      this.answerForm(request, response, formHandler).catch((error: unknown) =>
        this.respondToFailure(request, response, error),
      );
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendJson(response, HTTP_STATUS.METHOD_NOT_ALLOWED, { phase: this.phase });
      return;
    }
    if (path === STATUS_ROUTE) {
      sendJson(response, HTTP_STATUS.OK, { phase: this.phase });
      return;
    }
    if (path.startsWith(API_PREFIX)) {
      sendJson(response, HTTP_STATUS.UNAVAILABLE, { phase: this.phase });
      return;
    }
    if (path.startsWith(ASSETS_PREFIX)) {
      const asset = this.assets.byName.get(path.slice(ASSETS_PREFIX.length));
      if (asset) sendAsset(request, response, asset, CACHE.FOREVER);
      else sendJson(response, HTTP_STATUS.NOT_FOUND, { phase: this.phase });
      return;
    }
    if (FILE_LIKE_PATH.test(path)) {
      sendJson(response, HTTP_STATUS.NOT_FOUND, { phase: this.phase });
      return;
    }
    sendAsset(request, response, this.assets.index, CACHE.NEVER);
  }

  private async answerForm(
    request: IncomingMessage,
    response: ServerResponse,
    handle: FormHandler,
  ): Promise<void> {
    const form = await readSetupForm(request);
    const session = this.session;
    if (!session) {
      this.respondWithProblem(response, HTTP_STATUS.CONFLICT, SETUP_REFUSAL.FAILED);
      return;
    }
    const problem = await handle(session, form);
    if (problem) {
      this.respondWithProblem(
        response,
        STATUS_OF_REFUSAL[problem] ?? HTTP_STATUS.BAD_REQUEST,
        problem,
      );
      return;
    }
    sendJson(response, HTTP_STATUS.OK, { ok: true });
  }

  private respondWithProblem(
    response: ServerResponse,
    status: HttpStatus,
    problem: SetupProblem,
  ): void {
    this.logger.info('setup.rejected', { reason: problem });
    sendJson(response, status, { ok: false, problem });
  }

  private respondToFailure(
    request: IncomingMessage,
    response: ServerResponse,
    error: unknown,
  ): void {
    if (error instanceof FormTooLargeError) {
      this.logger.info('setup.rejected', { reason: error.message });
      sendJson(response, HTTP_STATUS.PAYLOAD_TOO_LARGE, {
        ok: false,
        problem: SETUP_REFUSAL.FAILED,
      });
      request.destroy();
      return;
    }
    if (error instanceof MalformedFormError) {
      this.logger.info('setup.rejected', { reason: error.message });
      sendJson(response, HTTP_STATUS.BAD_REQUEST, { ok: false, problem: SETUP_REFUSAL.FAILED });
      return;
    }
    this.logger.error('setup.failed', error);
    sendJson(response, HTTP_STATUS.INTERNAL_ERROR, { ok: false, problem: SETUP_REFUSAL.FAILED });
  }
}
