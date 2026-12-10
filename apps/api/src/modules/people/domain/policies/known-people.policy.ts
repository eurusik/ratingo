import { KNOWN_TITLES_PER_PERSON } from '../constants/known-people.constants';
import { type KnownPerson, type KnownTitle, type KnownTitleMatch } from '../entities/known-people';

type PosterMatch = KnownTitleMatch & { posterPath: string };

function hasPoster(match: KnownTitleMatch): match is PosterMatch {
  return match.posterPath !== null && match.posterPath !== '';
}

function newestFirst(a: KnownTitleMatch, b: KnownTitleMatch): number {
  const byActivity = b.activityAt.getTime() - a.activityAt.getTime();
  if (byActivity !== 0) return byActivity;
  if (a.mediaItemId === b.mediaItemId) return 0;
  return a.mediaItemId < b.mediaItemId ? -1 : 1;
}

function toKnownTitle(match: PosterMatch): KnownTitle {
  return {
    mediaItemId: match.mediaItemId,
    type: match.type,
    slug: match.slug,
    title: match.title,
    posterPath: match.posterPath,
  };
}

function latestTitles(matches: readonly KnownTitleMatch[]): KnownTitle[] {
  const seen = new Set<string>();
  const titles: KnownTitle[] = [];
  for (const match of [...matches].filter(hasPoster).sort(newestFirst)) {
    if (seen.has(match.mediaItemId)) continue;
    seen.add(match.mediaItemId);
    titles.push(toKnownTitle(match));
    if (titles.length === KNOWN_TITLES_PER_PERSON) break;
  }
  return titles;
}

function groupByPerson(matches: readonly KnownTitleMatch[]): Map<number, KnownTitleMatch[]> {
  const byPerson = new Map<number, KnownTitleMatch[]>();
  for (const match of matches) {
    const group = byPerson.get(match.personTmdbId);
    if (group) group.push(match);
    else byPerson.set(match.personTmdbId, [match]);
  }
  return byPerson;
}

export function pickKnownPeople(matches: readonly KnownTitleMatch[]): KnownPerson[] {
  return [...groupByPerson(matches)]
    .sort(([a], [b]) => a - b)
    .flatMap(([personTmdbId, personMatches]) => {
      const titles = latestTitles(personMatches);
      if (titles.length === 0) return [];
      return [
        {
          personTmdbId,
          inCast: personMatches.some((match) => match.inCast),
          inCrew: personMatches.some((match) => match.inCrew),
          titles,
        },
      ];
    });
}
