import type { NotificationItem } from '@/shared/api';
import { IMPORT_REVIEW_ROUTE } from '@/shared/config';
import { getDictionary } from '@/shared/i18n';
import { notificationTarget } from './notification-target';

const uk = getDictionary('uk');

const base: NotificationItem = {
  id: 'n',
  trigger: 'new_season',
  payload: { seasonNumber: 2 },
  isRead: false,
  createdAt: '2026-12-15T10:00:00Z',
  mediaSummary: {
    id: 'm',
    type: 'show',
    title: 'Ведмідь',
    slug: 'vedmid',
    poster: {
      thumb: '/t.jpg',
      small: '/s.jpg',
      medium: '/m.jpg',
      large: '/l.jpg',
      original: '/o.jpg',
    },
  },
};

describe('notificationTarget', () => {
  it('opens the title of a title notification, with its poster', () => {
    expect(notificationTarget(base, uk)).toEqual({
      href: '/shows/vedmid',
      title: 'Ведмідь',
      kind: 'Серіал',
      posterUrl: '/s.jpg',
    });
  });

  it('opens a discussion at the first new reply, or at the last one once all are read', () => {
    const reply: NonNullable<NotificationItem['reply']> = {
      reviewId: 'r-1',
      replyId: 'last',
      reason: 'your_review',
      actor: { username: 'marta', avatarUrl: null, anonymous: false },
      othersCount: 0,
      excerpt: 'так',
      hasSpoiler: false,
      firstUnreadReplyId: 'first-new',
      threadMuted: false,
    };
    const hrefOf = (part: Partial<typeof reply>) =>
      notificationTarget({ ...base, trigger: 'review_reply', reply: { ...reply, ...part } }, uk)
        .href;

    expect(hrefOf({})).toBe('/shows/vedmid/reviews#thread=r-1&reply=first-new');
    expect(hrefOf({ firstUnreadReplyId: null })).toBe(
      '/shows/vedmid/reviews#thread=r-1&reply=last',
    );
  });

  it('opens the review or the reply that got a reaction', () => {
    const reaction: NonNullable<NotificationItem['reaction']> = {
      reviewId: 'r-1',
      replyId: null,
      actor: { username: 'marta', avatarUrl: null, anonymous: false },
      othersCount: 0,
      reactions: ['heart'],
      excerpt: null,
      threadMuted: false,
    };
    const hrefOf = (replyId: string | null) =>
      notificationTarget(
        { ...base, trigger: 'review_reaction', reaction: { ...reaction, replyId } },
        uk,
      ).href;

    expect(hrefOf(null)).toBe('/shows/vedmid/reviews#thread=r-1');
    expect(hrefOf('a-1')).toBe('/shows/vedmid/reviews#thread=r-1&reply=a-1');
  });

  it('opens moderation for a new moderator', () => {
    const item: NotificationItem = {
      ...base,
      trigger: 'moderation',
      payload: null,
      mediaSummary: null,
    };

    expect(notificationTarget(item, uk)).toEqual({
      href: '/moderation',
      title: 'Ви тепер модератор',
      kind: 'Команда Ratingo',
      icon: 'moderation',
    });
  });

  it('opens the import review for an import notification, with no poster', () => {
    const item: NotificationItem = {
      ...base,
      trigger: 'import_review',
      payload: { importSource: 'kinorium', missingTitles: 37, showsWithoutProgress: 12 },
      mediaSummary: null,
    };

    expect(notificationTarget(item, uk)).toEqual({
      href: IMPORT_REVIEW_ROUTE,
      title: 'Імпорт з Кіноріуму',
      kind: 'Імпорт',
      icon: 'import',
    });
  });
});
