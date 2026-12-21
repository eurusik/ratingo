import { type ConfigService } from '@nestjs/config';

import { readInternalApiSecret } from './internal-api-secret';

const SECRET = 'internal-secret-value-0123456789abcdef';

function configWith(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('readInternalApiSecret', () => {
  it('returns the secret without warning when it is set', () => {
    const logger = { warn: jest.fn() };

    const secret = readInternalApiSecret(
      configWith({ INTERNAL_API_SECRET: SECRET, NODE_ENV: 'production' }),
      logger,
    );

    expect(secret).toBe(SECRET);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('warns once when production runs without the secret', () => {
    const logger = { warn: jest.fn() };

    const secret = readInternalApiSecret(configWith({ NODE_ENV: 'production' }), logger);

    expect(secret).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('stays quiet outside production', () => {
    const logger = { warn: jest.fn() };

    readInternalApiSecret(configWith({ NODE_ENV: 'development' }), logger);

    expect(logger.warn).not.toHaveBeenCalled();
  });
});
