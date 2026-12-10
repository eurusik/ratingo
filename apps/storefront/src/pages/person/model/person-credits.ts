import type { GridMedia } from '@/entities/media';
import type { CreditGroup, PersonCredit } from '@/shared/api';
import type { Dictionary } from '@/shared/i18n';
import { positiveNumber, scoreFromPercent, yearFromDate } from '@/shared/lib';

const UNTITLED = /^untitled\b/i;

const ROLE_ORDER: readonly CreditGroup[] = ['directing', 'writing', 'creator', 'acting'];

export type CreditTile =
  | { kind: 'catalog'; key: string; media: GridMedia; credit: PersonCredit }
  | { kind: 'missing'; key: string; title: string; credit: PersonCredit };

export function creditKey(credit: Pick<PersonCredit, 'mediaType' | 'tmdbId'>): string {
  return `${credit.mediaType}-${credit.tmdbId}`;
}

export function creditTitle(credit: Pick<PersonCredit, 'title'>, dict: Dictionary): string {
  return UNTITLED.test(credit.title.trim()) ? dict.personPage.untitled : credit.title;
}

export function toCreditTile(credit: PersonCredit, dict: Dictionary): CreditTile {
  const key = creditKey(credit);
  const title = creditTitle(credit, dict);
  const { media } = credit;
  if (!media) return { kind: 'missing', key, title, credit };
  return {
    kind: 'catalog',
    key,
    credit,
    media: {
      mediaItemId: media.id,
      type: credit.mediaType,
      slug: media.slug,
      title,
      year: yearFromDate(credit.releaseDate),
      posterUrl: credit.poster?.small,
      score: scoreFromPercent(media.stats.qualityScore),
      imdbRating: positiveNumber(media.externalRatings.imdb),
      criticsPercent: positiveNumber(media.externalRatings.rottenTomatoes),
    },
  };
}

export function creditRolesNote(groups: readonly CreditGroup[], dict: Dictionary): string {
  const labels = ROLE_ORDER.filter((group) => groups.includes(group)).map((group, index) => {
    const label = dict.personPage.creditRole[group];
    return index === 0 ? label : label.toLocaleLowerCase();
  });
  if (labels.length < 2) return labels.join('');
  return `${labels.slice(0, -1).join(', ')}${dict.personPage.and}${labels.at(-1)}`;
}

export function withoutCredits(
  credits: readonly PersonCredit[],
  shown: readonly PersonCredit[],
): PersonCredit[] {
  const shownKeys = new Set(shown.map(creditKey));
  return credits.filter((credit) => !shownKeys.has(creditKey(credit)));
}
