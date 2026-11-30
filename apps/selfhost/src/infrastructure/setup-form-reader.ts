import { type IncomingMessage } from 'node:http';

import { SETUP_FORM_FIELDS, type SetupForm } from '../domain/setup-form';

import { isRecord } from './files';

const MAX_BODY_BYTES = 16 * 1024;
const BODY_TIMEOUT_MS = 10_000;

export class FormTooLargeError extends Error {
  constructor() {
    super('setup form is too large');
    this.name = 'FormTooLargeError';
  }
}

export class MalformedFormError extends Error {
  constructor(reason: string) {
    super(`setup form is not usable: ${reason}`);
    this.name = 'MalformedFormError';
  }
}

const readBody = (request: IncomingMessage): Promise<string> =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    const tooSlow = setTimeout(
      () => reject(new MalformedFormError('the browser sent it too slowly')),
      BODY_TIMEOUT_MS,
    );
    const settle =
      <T>(finish: (value: T) => void) =>
      (value: T) => {
        clearTimeout(tooSlow);
        finish(value);
      };
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        request.removeAllListeners('data');
        settle(reject)(new FormTooLargeError());
        return;
      }
      chunks.push(chunk);
    });
    request.once('end', () => settle(resolve)(Buffer.concat(chunks).toString('utf8')));
    request.once('error', settle(reject));
    request.once('close', () =>
      settle(reject)(new MalformedFormError('the browser closed the request')),
    );
  });

const parseForm = (body: string): SetupForm => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new MalformedFormError('it is not JSON');
  }
  if (!isRecord(parsed)) throw new MalformedFormError('it is not a JSON object');
  const form: SetupForm = {};
  for (const name of SETUP_FORM_FIELDS) {
    const value = parsed[name];
    if (typeof value === 'string') form[name] = value;
  }
  return form;
};

export const readSetupForm = async (request: IncomingMessage): Promise<SetupForm> =>
  parseForm(await readBody(request));
