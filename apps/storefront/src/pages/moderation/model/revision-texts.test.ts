import type { Revision } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { revisionAuthor, revisionPlace, revisionSummary } from './revision-texts';
import { POSTER_CHANGE, UNKNOWN_FIELD, revision } from './revision.fixture';

const uk = getDictionary('uk');
const { moderation } = uk;
const OVERVIEW = { field: 'episode.overview' } as const;
const ORIGINAL = { field: 'media.originalTitle' } as const;
const ENGLISH = { field: 'media.englishTitle' } as const;
const NOTHING_LEFT = { textAfter: null, isAfterOurs: false } as const;

describe('revisionPlace', () => {
  it('names the episode only when an episode was changed', () => {
    expect(revisionPlace(revision(), moderation)).toBe('Тихий берег, сезон 1, серія 2');
    expect(revisionPlace(revision({ seasonNumber: null, episodeNumber: null }), moderation)).toBe(
      'Тихий берег',
    );
    expect(revisionPlace(revision({ seasonNumber: 0, episodeNumber: 0 }), moderation)).toBe(
      'Тихий берег, сезон 0, серія 0',
    );
  });
});

describe('revisionSummary', () => {
  it.each<[string, Partial<Revision>, string]>([
    ['a new title', {}, 'Назва: Pilot → Пілот'],
    ['a new overview', OVERVIEW, 'Змінено опис'],
    ['a title where there was none', { textBefore: null }, 'Додано назву: Пілот'],
    ['an overview where there was none', { ...OVERVIEW, textBefore: null }, 'Додано опис'],
    ['our title removed', { isAfterOurs: false }, 'Повернуто назву з джерела'],
    ['a restored title', { origin: 'revert' }, 'Повернуто назву: Пілот'],
    ['a restored overview', { ...OVERVIEW, origin: 'revert' }, 'Повернуто старий опис'],
    ['a new original title', ORIGINAL, 'Оригінальна назва: Pilot → Пілот'],
    ['a new English title', ENGLISH, 'Назва англійською: Pilot → Пілот'],
    ['an added English title', { ...ENGLISH, textBefore: null }, 'Додано назву англійською: Пілот'],
    [
      'our original title removed',
      { ...ORIGINAL, isAfterOurs: false },
      'Повернуто оригінальну назву з джерела',
    ],
    [
      'a restored original title',
      { ...ORIGINAL, origin: 'revert' },
      'Повернуто оригінальну назву: Пілот',
    ],
    [
      'an English title that is gone',
      { ...ENGLISH, ...NOTHING_LEFT },
      'Прибрано назву англійською',
    ],
    [
      'a revert to no English title',
      { ...ENGLISH, ...NOTHING_LEFT, origin: 'revert' },
      'Прибрано назву англійською',
    ],
    ['an overview that is gone', { ...OVERVIEW, ...NOTHING_LEFT }, 'Прибрано опис'],
    ['a new poster', POSTER_CHANGE, 'Змінено постер'],
    ['a new backdrop', { ...POSTER_CHANGE, field: 'media.backdropPath' }, 'Змінено фон'],
    ['a poster where there was none', { ...POSTER_CHANGE, pictureBefore: null }, 'Додано постер'],
    ['a poster of TMDB', { ...POSTER_CHANGE, isAfterOurs: false }, 'Повернуто постер із TMDB'],
    ['a restored poster', { ...POSTER_CHANGE, origin: 'revert' }, 'Повернуто старий постер'],
    [
      'a poster that is gone',
      { ...POSTER_CHANGE, pictureAfter: null, isAfterOurs: false, origin: 'revert' },
      'Прибрано постер',
    ],
    ['a title moved by the site', { origin: 'relocate' }, 'Назву перенесено за серією'],
    [
      'an overview hidden by the site',
      { ...OVERVIEW, origin: 'detach', isAfterOurs: false, textAfter: null },
      'Опис сховано, серію не впізнали',
    ],
  ])('describes %s', (_name, changes, expected) => {
    expect(revisionSummary(revision(changes), uk, 'uk')).toBe(expected);
  });

  it.each(['direct', 'revert', 'relocate'] as const)(
    'asks to reload the page for a field that this version does not know, origin: %s',
    (origin) => {
      const change = revision({ ...UNKNOWN_FIELD, origin, textBefore: null, textAfter: null });
      expect(revisionSummary(change, uk, 'uk')).toBe('Щоб побачити цю зміну, оновіть сторінку');
    },
  );
});

describe('revisionAuthor', () => {
  it('names the person, the site or a removed account', () => {
    expect(revisionAuthor(revision(), moderation)).toBe('oksana');
    expect(revisionAuthor(revision({ actor: null }), moderation)).toBe('Видалений акаунт');
    expect(revisionAuthor(revision({ actor: null, origin: 'relocate' }), moderation)).toBe('Сайт');
  });
});
