import type { MediaType, Subscription, SubscriptionTrigger } from '@/shared/api';
import { matchesSearch, yearFromDate } from '@/shared/lib';

export interface FollowedTitle {
  mediaItemId: string;
  type: MediaType;
  slug: string;
  title: string;
  year?: number;
  imageUrl?: string;
  triggers: SubscriptionTrigger[];
}

export function groupFollowedTitles(subscriptions: readonly Subscription[]): FollowedTitle[] {
  const titles = new Map<string, FollowedTitle>();
  for (const { mediaItemId, trigger, mediaSummary } of subscriptions) {
    const known = titles.get(mediaItemId);
    if (known) {
      if (!known.triggers.includes(trigger)) known.triggers.push(trigger);
      continue;
    }
    titles.set(mediaItemId, {
      mediaItemId,
      type: mediaSummary.type,
      slug: mediaSummary.slug,
      title: mediaSummary.title,
      year: yearFromDate(mediaSummary.releaseDate),
      imageUrl: mediaSummary.poster?.medium,
      triggers: [trigger],
    });
  }
  return [...titles.values()];
}

export function matchingFollowedTitles(
  titles: readonly FollowedTitle[],
  query: string,
): FollowedTitle[] {
  return titles.filter((title) => matchesSearch(title.title, query));
}

const TRIGGER_RANK: Record<SubscriptionTrigger, number> = {
  new_episode: 0,
  new_season: 1,
  premiere: 2,
  release: 3,
  on_streaming: 4,
  status_changed: 5,
};

export function leadingTrigger(triggers: readonly SubscriptionTrigger[]): SubscriptionTrigger {
  return triggers.reduce((lead, trigger) =>
    TRIGGER_RANK[trigger] < TRIGGER_RANK[lead] ? trigger : lead,
  );
}
