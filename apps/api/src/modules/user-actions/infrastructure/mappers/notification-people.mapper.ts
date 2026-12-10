import { ImageMapper } from '@/common/mappers/image.mapper';
import { generatePersonSlug } from '@/common/utils/slug.util';
import { type NotificationPeople } from '@/modules/user-actions/domain/entities/user-notification.entity';

export interface FollowedPersonRow {
  mediaItemId: string;
  tmdbId: number;
  name: string;
  profilePath: string | null;
  total: number;
}

export function toNotificationPeopleByTitle(
  rows: FollowedPersonRow[],
): Map<string, NotificationPeople> {
  const byTitle = new Map<string, NotificationPeople>();
  for (const row of rows) {
    const entry = byTitle.get(row.mediaItemId) ?? { people: [], total: row.total };
    entry.people.push({
      tmdbId: row.tmdbId,
      name: row.name,
      slug: generatePersonSlug(row.name),
      profile: ImageMapper.toProfile(row.profilePath),
    });
    byTitle.set(row.mediaItemId, entry);
  }
  return byTitle;
}
