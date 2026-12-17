import fc from 'fast-check';
import { USER_AGENT_SAMPLES } from './visitor-kind.fixtures.testing';
import { documentCacheControl } from './page-cache-control';

const EDGE_CACHED = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400';
const UNCACHED = 'private, no-store';

const samplesOf = (...kinds: Array<keyof typeof USER_AGENT_SAMPLES>) =>
  kinds.flatMap((kind) => USER_AGENT_SAMPLES[kind]);

describe('documentCacheControl', () => {
  it.each(samplesOf('human', 'search', 'ai_search'))(
    'lets the edge keep the page for %s',
    (_name, userAgent) => {
      expect(documentCacheControl({ userAgent, hasLocaleCookie: false })).toBe(EDGE_CACHED);
    },
  );

  it.each(samplesOf('ai_training', 'other_bot'))(
    'keeps the page rendered for %s out of every shared cache',
    (_name, userAgent) => {
      expect(documentCacheControl({ userAgent, hasLocaleCookie: false })).toBe(UNCACHED);
    },
  );

  it('keeps a page in a chosen language out of shared caches, whoever asks', () => {
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: null }), (userAgent) => {
        expect(documentCacheControl({ userAgent, hasLocaleCookie: true })).toBe(UNCACHED);
      }),
    );
  });

  it('treats a request without a user agent as a bot', () => {
    expect(documentCacheControl({ userAgent: null, hasLocaleCookie: false })).toBe(UNCACHED);
  });
});
