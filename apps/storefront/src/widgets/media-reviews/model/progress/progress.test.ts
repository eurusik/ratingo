import fc from 'fast-check';
import type { AuthorProgress, SpoilerLevel } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { isAhead, isSpoilerHidden, progressLabel, showsProgress, spoilerLabel } from './progress';

const uk = getDictionary('uk');
const at = (season: number, episode: number): AuthorProgress => ({
  season,
  episode,
  finished: false,
});
const DONE: AuthorProgress = { season: null, episode: null, finished: true };
const upTo = (season: number, episode: number): SpoilerLevel => ({
  kind: 'episode',
  season,
  episode,
});

describe('isAhead', () => {
  it.each([
    [at(2, 8), at(2, 4), true],
    [at(3, 1), at(2, 9), true],
    [at(2, 4), at(2, 4), false],
    [at(1, 9), at(2, 1), false],
    [DONE, at(2, 4), true],
    [DONE, DONE, false],
    [at(2, 8), DONE, false],
    [at(1, 1), null, true],
    [at(1, 1), undefined, false],
  ])('author %j, viewer %j: %s', (author, viewer, expected) => {
    expect(isAhead(author, viewer)).toBe(expected);
  });
});

describe('showsProgress', () => {
  it('shows people who are ahead and people who finished', () => {
    expect(showsProgress(at(2, 8), at(2, 4))).toBe(true);
    expect(showsProgress(at(2, 2), at(2, 4))).toBe(false);
    expect(showsProgress(DONE, DONE)).toBe(true);
  });

  it('waits with anything but finished until the viewer’s own progress is known', () => {
    expect(showsProgress(at(2, 8), undefined)).toBe(false);
    expect(showsProgress(DONE, undefined)).toBe(true);
  });
});

describe('isSpoilerHidden', () => {
  it('opens a spoiler only once the viewer has reached it', () => {
    expect(isSpoilerHidden(upTo(2, 7), at(2, 6))).toBe(true);
    expect(isSpoilerHidden(upTo(2, 7), at(2, 7))).toBe(false);
    expect(isSpoilerHidden({ kind: 'finished', season: null, episode: null }, at(9, 9))).toBe(true);
    expect(isSpoilerHidden({ kind: 'finished', season: null, episode: null }, DONE)).toBe(false);
  });

  it('keeps a spoiler hidden for guests, for unknown progress and when its level is unknown', () => {
    const unknown: SpoilerLevel = { kind: 'unknown', season: null, episode: null };

    expect(isSpoilerHidden(upTo(1, 1), null)).toBe(true);
    expect(isSpoilerHidden(upTo(1, 1), undefined)).toBe(true);
    expect(isSpoilerHidden(unknown, DONE)).toBe(true);
    expect(isSpoilerHidden(null, null)).toBe(false);
  });

  it('hides a spoiler from its author’s position exactly when that author is ahead', () => {
    const position = fc.integer({ min: 1, max: 5 });
    fc.assert(
      fc.property(position, position, position, position, (s1, e1, s2, e2) => {
        expect(isSpoilerHidden(upTo(s1, e1), at(s2, e2))).toBe(isAhead(at(s1, e1), at(s2, e2)));
      }),
    );
  });
});

describe('labels', () => {
  it('names the progress for shows and movies', () => {
    expect(progressLabel(at(2, 8), 'show', uk)).toEqual({
      full: 'дивиться С2 Е8',
      short: 'С2 Е8',
      spoken: 'Зараз на 2 сезоні, 8 серії',
    });
    expect(progressLabel(DONE, 'show', uk).full).toBe('подивились усе');
    expect(progressLabel(DONE, 'movie', uk).full).toBe('подивились');
  });

  it('says how far a spoiler goes', () => {
    const finished: SpoilerLevel = { kind: 'finished', season: null, episode: null };

    expect(spoilerLabel(upTo(2, 7), 'show', uk)).toBe('Спойлер до С2 Е7. Показати');
    expect(spoilerLabel(finished, 'show', uk)).toBe('Спойлер до фіналу. Показати');
    expect(spoilerLabel(finished, 'movie', uk)).toBe('Спойлер до фільму. Показати');
  });
});
