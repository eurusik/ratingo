import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import type { PushBannerContent } from '@/modules/user-actions/domain/push/push-banner';
import type { PushReply } from '@/modules/user-actions/domain/push/push-candidate.entity';
import {
  ANDOR,
  minutesBefore,
  NOON_IN_KYIV as NOW,
  pushDevice,
  pushTitle,
} from '@/modules/user-actions/push.testing';

import { pushCopy, shortenAtWord } from './push-copy';
import { toPushMessage } from './push-message';

const THANKS: PushReply = {
  reviewId: 'review-1',
  replyId: 'reply-9',
  content: 'Дякую, після твого відгуку дала йому шанс',
  hasSpoiler: false,
  actorId: 'sofiia',
  actorUsername: 'sofiia',
};
const DUNE = pushTitle('dune', { type: MediaType.MOVIE, title: 'Дюна: Частина третя' });
const BEAR = pushTitle('the-bear', { title: 'Ведмідь' });

const replyBanner = (reply: Partial<PushReply> = {}, title = ANDOR): PushBannerContent => ({
  kind: 'reply',
  title,
  reply: { ...THANKS, ...reply },
  openReplyId: 'reply-7',
});
const threadBanner = (othersCount: number, actorUsername: string | null = 'sofiia') =>
  ({
    kind: 'thread',
    title: ANDOR,
    reply: { ...THANKS, actorUsername },
    openReplyId: 'reply-7',
    repliesCount: 3,
    othersCount,
  }) as const;

describe('pushCopy', () => {
  it.each<[PushBannerContent, string, string]>([
    [replyBanner(), 'sofiia відповідає', 'Андор: Дякую, після твого відгуку дала йому шанс'],
    [replyBanner({ hasSpoiler: true }), 'sofiia відповідає', 'Андор: відповідь зі спойлером'],
    [
      replyBanner({ actorUsername: null }),
      'Нова відповідь',
      'Андор: Дякую, після твого відгуку дала йому шанс',
    ],
    [
      replyBanner(
        { content: 'Фінал досі кращий за всі' },
        pushTitle('strangelove', {
          title: 'Доктор Стрейнджлав, або Як я перестав хвилюватися і полюбив бомбу',
        }),
      ),
      'sofiia відповідає',
      'Доктор Стрейнджлав, або Як я…: Фінал досі кращий за всі',
    ],
    [
      threadBanner(2),
      'sofiia і ще 2 відповіли',
      'Андор: Дякую, після твого відгуку дала йому шанс',
    ],
    [threadBanner(0), 'sofiia відповідає', 'Андор: Дякую, після твого відгуку дала йому шанс'],
    [
      threadBanner(2, null),
      'Нові відповіді: 3',
      'Андор: Дякую, після твого відгуку дала йому шанс',
    ],
    [
      { kind: 'threads', titles: [ANDOR, BEAR], repliesCount: 4 },
      'Нові відповіді: 4',
      'Андор, Ведмідь',
    ],
    [
      { kind: 'release', title: ANDOR, release: { kind: 'episode', season: 2, episode: 8 } },
      'Андор',
      'Вийшла серія С2 Е8',
    ],
    [
      {
        kind: 'release',
        title: ANDOR,
        release: { kind: 'episodes', season: 2, first: 1, last: 10 },
      },
      'Андор',
      'Вийшли серії 1–10 сезону 2',
    ],
    [{ kind: 'releases', titles: [ANDOR, BEAR], hasMovies: false }, 'Нові серії', 'Андор, Ведмідь'],
    [
      {
        kind: 'releases',
        titles: [ANDOR, DUNE, BEAR, pushTitle('a'), pushTitle('b')],
        hasMovies: true,
      },
      'Вийшло нове',
      'Андор, Дюна: Частина третя, Ведмідь і ще 2',
    ],
  ])('writes the agreed Ukrainian text %#', (content, title, body) => {
    expect(pushCopy(content, 'uk')).toEqual({ title, body });
  });

  it('uses the English title and texts on an English device', () => {
    expect(pushCopy(replyBanner({ content: 'Thanks' }), 'en')).toEqual({
      title: 'sofiia replied',
      body: 'Andor: Thanks',
    });
  });

  it('cuts by the word and never past the limit', () => {
    expect(shortenAtWord('один два три', 9)).toBe('один два…');
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme' }), fc.integer({ min: 2, max: 40 }), (text, max) => {
        expect(Array.from(shortenAtWord(text, max)).length).toBeLessThanOrEqual(max);
      }),
    );
  });
});

describe('toPushMessage', () => {
  const messageOf = (content: PushBannerContent, notificationIds = ['n-1', 'n-2']) =>
    toPushMessage(
      { content, notificationIds, newestAt: minutesBefore(NOW, 60) },
      pushDevice(),
      5,
      NOW,
    );
  const notificationOf = (content: PushBannerContent) =>
    JSON.parse(messageOf(content).body).notification;

  it('is a declarative message that carries the bell number', () => {
    expect(JSON.parse(messageOf(replyBanner()).body)).toMatchObject({
      web_push: 8030,
      mutable: true,
      notification: { lang: 'uk', tag: 'thread-review-1', data: { unreadCount: 5 } },
    });
  });

  it('opens the first unread reply and names the notification to mark as read', () => {
    expect(notificationOf(replyBanner()).navigate).toBe(
      'https://ratingo.test/shows/andor/reviews#thread=review-1&reply=reply-7&notification=n-1',
    );
  });

  it('opens the title of a release and the center for a digest', () => {
    expect(
      notificationOf({ kind: 'release', title: DUNE, release: { kind: 'cinema' } }).navigate,
    ).toBe('https://ratingo.test/movies/dune#notification=n-1,n-2');
    expect(
      notificationOf({ kind: 'releases', titles: [ANDOR, DUNE], hasMovies: true }).navigate,
    ).toBe('https://ratingo.test/notifications');
  });

  it('lives until the news is a day old and is replaced within its thread', () => {
    const message = messageOf(replyBanner());
    expect(message.ttlSeconds).toBe(23 * 3600);
    expect(message.topic).toMatch(/^[\w-]{32}$/);
    expect(messageOf(threadBanner(1)).topic).toBe(message.topic);
    expect(messageOf(replyBanner({ reviewId: 'review-2' })).topic).not.toBe(message.topic);
  });
});
