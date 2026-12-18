import fc from 'fast-check';
import { VISITOR_KIND, isVisitorKind, type VisitorKind } from '@ratingo/web-core/visitor';

import { USER_AGENT_MAX_LENGTH } from './constants';
import { USER_AGENT_SAMPLES } from './visitor-kind.fixtures.testing';
import { classifyVisitor, hasCrawlerMarker, servesStoredPageOnly } from './visitor-kind';

const SAMPLES = Object.entries(USER_AGENT_SAMPLES).flatMap(([kind, samples]) =>
  samples.map(([name, userAgent]) => [kind as VisitorKind, name, userAgent] as const),
);

describe('classifyVisitor', () => {
  it.each(SAMPLES)('classifies as %s: %s', (kind, _name, userAgent) => {
    expect(classifyVisitor(userAgent)).toBe(kind);
  });

  it.each([undefined, null, '', '   '])(
    'treats a missing user agent (%p) as another bot',
    (userAgent) => {
      expect(classifyVisitor(userAgent)).toBe(VISITOR_KIND.OTHER_BOT);
    },
  );

  it('matches case-insensitively', () => {
    expect(classifyVisitor('GPTBOT')).toBe(VISITOR_KIND.AI_TRAINING);
    expect(classifyVisitor('MOZILLA/5.0 (COMPATIBLE; GOOGLEBOT/2.1)')).toBe(VISITOR_KIND.SEARCH);
  });

  it('reads only the start of a very long user agent', () => {
    const browser = 'Mozilla/5.0 ';
    const padding = 'a'.repeat(USER_AGENT_MAX_LENGTH - browser.length);
    expect(classifyVisitor(`${browser}${padding}GPTBot`)).toBe(VISITOR_KIND.HUMAN);
  });

  it('prefers an AI search agent over an AI training crawler', () => {
    expect(classifyVisitor('Mozilla/5.0 (compatible; ChatGPT-User/1.0; GPTBot/1.2)')).toBe(
      VISITOR_KIND.AI_SEARCH,
    );
  });

  it('prefers a known marker over the generic bot fallback', () => {
    expect(classifyVisitor('Mozilla/5.0 (compatible; ClaudeBot/1.0)')).toBe(
      VISITOR_KIND.AI_TRAINING,
    );
  });

  it('always returns a known kind', () => {
    fc.assert(
      fc.property(fc.option(fc.string({ maxLength: 2000 }), { nil: undefined }), (userAgent) => {
        expect(isVisitorKind(classifyVisitor(userAgent))).toBe(true);
      }),
    );
  });

  it('keeps an AI training crawler that also names a search engine', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 100 }), fc.string({ maxLength: 100 }), (head, tail) => {
        expect(classifyVisitor(`GPTBot ${head} ${tail} Googlebot`)).toBe(VISITOR_KIND.AI_TRAINING);
      }),
    );
  });

  it('never calls a user agent without a browser prefix human', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 200 }).filter((value) => !/^\s*(mozilla|opera)\//i.test(value)),
        (userAgent) => {
          expect(classifyVisitor(userAgent)).not.toBe(VISITOR_KIND.HUMAN);
        },
      ),
    );
  });
});

describe('hasCrawlerMarker', () => {
  it.each(
    (['search', 'ai_search', 'ai_training'] as const).flatMap((kind) => USER_AGENT_SAMPLES[kind]),
  )('finds a crawler in %s', (_name, userAgent) => {
    expect(hasCrawlerMarker(userAgent)).toBe(true);
  });

  it.each(USER_AGENT_SAMPLES.human)('finds none in %s', (_name, userAgent) => {
    expect(hasCrawlerMarker(userAgent)).toBe(false);
  });

  it.each([
    '',
    'UCWEB/2.0 (MIDP-2.0; U; Adr 9) UCBrowser/U2',
    'Dalvik/2.1.0 (Linux; U; Android 13)',
  ])('keeps an unusual browser %p unmarked, so its page still fills', (userAgent) => {
    expect(hasCrawlerMarker(userAgent)).toBe(false);
  });
});

describe('servesStoredPageOnly', () => {
  it.each([
    [VISITOR_KIND.HUMAN, false],
    [VISITOR_KIND.SEARCH, false],
    [VISITOR_KIND.AI_SEARCH, false],
    [VISITOR_KIND.AI_TRAINING, true],
    [VISITOR_KIND.OTHER_BOT, true],
  ])('%s gets the stored page only: %s', (kind, expected) => {
    expect(servesStoredPageOnly(kind)).toBe(expected);
  });
});
