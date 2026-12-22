import { getDictionary } from '@/shared/i18n';
import { joinedSince, progressHereText } from './person-card-copy';

const uk = getDictionary('uk');

describe('joinedSince', () => {
  it('names the month in the right case', () => {
    expect(joinedSince('2026-03-01T00:00:00.000Z', 'uk', uk)).toBe('У Ratingo з березня 2026');
    expect(joinedSince('2026-03-01T00:00:00.000Z', 'en', getDictionary('en'))).toBe(
      'On Ratingo since March 2026',
    );
  });
});

describe('progressHereText', () => {
  it.each([
    [{ kind: 'show', season: 2, episode: 8, finished: false }, 'Тут зараз на 2 сезоні, 8 серії'],
    [{ kind: 'show', season: 3, episode: 1, finished: true }, 'Цей серіал подивились повністю'],
    [{ kind: 'show', season: null, episode: null, finished: false }, null],
    [{ kind: 'movie', season: null, episode: null, finished: true }, 'Цей фільм подивились'],
    [{ kind: 'movie', season: null, episode: null, finished: false }, null],
    [null, null],
  ] as const)('%j reads as %s', (progress, text) => {
    expect(progressHereText(progress, uk)).toBe(text);
  });
});
