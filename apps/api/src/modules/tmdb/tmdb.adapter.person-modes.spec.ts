import { HttpStatus } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';

import { TmdbApiException } from '@/common/exceptions';
import tmdbConfig from '@/config/tmdb.config';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';

import { buildTmdbPersonFixture } from './__fixtures__/tmdb-person.testing';
import { TmdbAdapter } from './tmdb.adapter';

const mockFetch = jest.fn();
global.fetch = mockFetch;

const INTERACTIVE_TIMEOUT_MS = 4000;

function response(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: new Headers(),
    json: () => Promise.resolve(body),
  };
}

describe('TmdbAdapter.getPerson fetch modes', () => {
  let adapter: TmdbAdapter;
  let emit: jest.Mock;

  beforeEach(async () => {
    mockFetch.mockReset();
    emit = jest.fn();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TmdbAdapter,
        {
          provide: tmdbConfig.KEY,
          useValue: { apiKey: 'test-api-key', apiUrl: 'https://api.themoviedb.org/3' },
        },
        { provide: EventEmitter2, useValue: { emit } },
      ],
    }).compile();
    adapter = module.get(TmdbAdapter);
  });

  describe('interactive', () => {
    it('does not retry a 429', async () => {
      mockFetch.mockResolvedValue(response(HttpStatus.TOO_MANY_REQUESTS));

      const attempt = adapter.getPerson(17419, PERSON_FETCH_MODE.INTERACTIVE);

      await expect(attempt).rejects.toBeInstanceOf(TmdbApiException);
      await expect(attempt).rejects.toMatchObject({
        details: { statusCode: HttpStatus.TOO_MANY_REQUESTS },
      });
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('does not retry a 503', async () => {
      mockFetch.mockResolvedValue(response(HttpStatus.SERVICE_UNAVAILABLE));

      await expect(adapter.getPerson(17419, PERSON_FETCH_MODE.INTERACTIVE)).rejects.toBeInstanceOf(
        TmdbApiException,
      );
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('turns a timeout into a TMDB exception after one attempt', async () => {
      mockFetch.mockImplementation((_url: string, init: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            const aborted = new Error('aborted');
            aborted.name = 'AbortError';
            reject(aborted);
          });
        });
      });
      jest.useFakeTimers();

      try {
        const attempt = adapter.getPerson(17419, PERSON_FETCH_MODE.INTERACTIVE);
        await Promise.all([
          expect(attempt).rejects.toBeInstanceOf(TmdbApiException),
          jest.advanceTimersByTimeAsync(INTERACTIVE_TIMEOUT_MS),
        ]);
        expect(mockFetch).toHaveBeenCalledTimes(1);
      } finally {
        jest.useRealTimers();
      }
    });

    it('returns null on a 404 without reporting an API failure', async () => {
      mockFetch.mockResolvedValue(response(HttpStatus.NOT_FOUND));

      await expect(adapter.getPerson(1, PERSON_FETCH_MODE.INTERACTIVE)).resolves.toBeNull();
      expect(emit).not.toHaveBeenCalled();
    });
  });

  describe('background', () => {
    it('retries a transient failure', async () => {
      mockFetch
        .mockResolvedValueOnce(response(HttpStatus.SERVICE_UNAVAILABLE))
        .mockResolvedValueOnce(response(HttpStatus.OK, buildTmdbPersonFixture()));

      const person = await adapter.getPerson(17419, PERSON_FETCH_MODE.BACKGROUND);

      expect(person?.tmdbId).toBe(17419);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    }, 10000);
  });
});
