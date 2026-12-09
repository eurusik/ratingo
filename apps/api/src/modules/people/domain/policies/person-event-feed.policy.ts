import {
  type EventFeed,
  type EventFeedCandidate,
  type EventFeedItem,
  type EventFeedPerson,
  type EventFeedQuery,
} from '../entities/person-event-feed';
import { comparePersonCreditKeys, personCreditKeyOf } from '../utils/person-credit-key';

export function buildEventFeed(
  candidates: readonly EventFeedCandidate[],
  { since, limit, offset }: EventFeedQuery,
): EventFeed {
  const byTitle = new Map<string, EventFeedCandidate[]>();
  for (const candidate of candidates.filter((item) => isVisible(item, since))) {
    const key = `${candidate.kind}_${personCreditKeyOf(candidate)}`;
    byTitle.set(key, [...(byTitle.get(key) ?? []), candidate]);
  }
  const items = [...byTitle.values()].map(toItem).sort(compareItems);
  return {
    items: items.slice(offset, offset + limit),
    total: items.length,
    hasMore: offset + limit < items.length,
  };
}

function isVisible(candidate: EventFeedCandidate, since: Date | null): boolean {
  const after = Math.max(candidate.followedAt.getTime(), since?.getTime() ?? 0);
  return (
    !candidate.personIsAdult &&
    candidate.occurredAt.getTime() > after &&
    matchesNotifyGroups(candidate)
  );
}

function matchesNotifyGroups({ notifyGroups, creditGroups }: EventFeedCandidate): boolean {
  return notifyGroups === null || creditGroups.some((group) => notifyGroups.includes(group));
}

function toItem(events: EventFeedCandidate[]): EventFeedItem {
  const newestFirst = [...events].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  const [latest] = newestFirst;
  const newestKnown = <K extends SnapshotField>(field: K): EventFeedCandidate[K] =>
    newestKnownValue(newestFirst, field);
  return {
    kind: latest.kind,
    occurredAt: latest.occurredAt,
    mediaType: latest.mediaType,
    titleTmdbId: latest.titleTmdbId,
    title: latest.title,
    posterPath: newestKnown('posterPath'),
    releaseDate: newestKnown('releaseDate'),
    titleStatus: newestKnown('titleStatus'),
    media: latest.media,
    people: events.map(toPerson).sort(comparePeople),
  };
}

type SnapshotField = 'posterPath' | 'releaseDate' | 'titleStatus';

function newestKnownValue<K extends SnapshotField>(
  newestFirst: readonly EventFeedCandidate[],
  field: K,
): EventFeedCandidate[K] {
  return newestFirst.find((event) => event[field] !== null)?.[field] ?? null;
}

function toPerson(candidate: EventFeedCandidate): EventFeedPerson {
  return {
    tmdbId: candidate.personTmdbId,
    name: candidate.personName,
    profilePath: candidate.personProfilePath,
    creditGroups: candidate.creditGroups,
    jobs: candidate.jobs,
    character: candidate.character,
  };
}

function comparePeople(a: EventFeedPerson, b: EventFeedPerson): number {
  return a.name.localeCompare(b.name) || a.tmdbId - b.tmdbId;
}

function compareItems(a: EventFeedItem, b: EventFeedItem): number {
  return (
    b.occurredAt.getTime() - a.occurredAt.getTime() ||
    comparePersonCreditKeys(a, b) ||
    a.kind.localeCompare(b.kind)
  );
}
