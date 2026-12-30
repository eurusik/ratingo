import type { LoggedTrailer, Revision } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { revisionDetails, trailerChange } from './revision.fixture';
import { reasonLabel, revisionSummary } from './revision-texts';
import { trailerRevertOf } from './trailer-changes';

const uk = getDictionary('uk');
const OFFICIAL: LoggedTrailer = { name: 'Офіційний', language: 'uk', isHidden: false };
const RENAMED = { ...OFFICIAL, name: 'Другий трейлер' };
const ENGLISH = { ...OFFICIAL, language: 'en' };
const HIDDEN = { ...OFFICIAL, isHidden: true };

describe('the summary of a trailer change', () => {
  it.each<[string, Partial<Revision>, string]>([
    ['added', trailerChange('added', null, OFFICIAL), 'Додано трейлер: Офіційний'],
    [
      'renamed',
      trailerChange('edited', OFFICIAL, RENAMED),
      'Назва трейлера: Офіційний → Другий трейлер',
    ],
    [
      'given another language',
      trailerChange('edited', OFFICIAL, ENGLISH),
      'Мова трейлера: Українська → Англійська',
    ],
    [
      'renamed and given another language',
      trailerChange('edited', OFFICIAL, { ...RENAMED, language: 'zxx' }),
      'Змінено трейлер: Другий трейлер',
    ],
    ['hidden', trailerChange('hidden', OFFICIAL, HIDDEN), 'Сховано трейлер: Офіційний'],
    ['shown', trailerChange('shown', HIDDEN, OFFICIAL), 'Показано трейлер: Офіційний'],
    ['returned', trailerChange('returned', RENAMED, OFFICIAL), 'Повернуто трейлер: Офіційний'],
    ['removed', trailerChange('returned', OFFICIAL, null), 'Прибрано трейлер: Офіційний'],
  ])('says that it was %s', (_name, change, expected) => {
    expect(revisionSummary({ ...revisionDetails(), ...change }, uk, 'uk')).toBe(expected);
  });
});

describe('what a revert does to a trailer', () => {
  it('removes a trailer that was added', () => {
    const details = revisionDetails(trailerChange('added', null, OFFICIAL));
    expect(trailerRevertOf(details)).toMatchObject({ isRemoval: true, trailer: OFFICIAL });
  });

  it('returns a trailer that was hidden', () => {
    const details = revisionDetails({
      ...trailerChange('hidden', OFFICIAL, HIDDEN),
      restoredTrailer: OFFICIAL,
    });
    expect(trailerRevertOf(details)).toMatchObject({ isRemoval: false, trailer: OFFICIAL });
  });

  it('takes a trailer that was shown off the page again', () => {
    const details = revisionDetails({
      ...trailerChange('shown', HIDDEN, OFFICIAL),
      restoredTrailer: HIDDEN,
    });
    expect(trailerRevertOf(details).isRemoval).toBe(true);
  });
});

it('calls the shared reason by what it means for a trailer', () => {
  const { moderation } = uk;
  expect(reasonLabel('copied_or_russian', 'media.videos', moderation)).toBe('Російською мовою');
  expect(reasonLabel('copied_or_russian', 'media.overview', moderation)).toBe(
    moderation.revert.reasons.copied_or_russian,
  );
});
