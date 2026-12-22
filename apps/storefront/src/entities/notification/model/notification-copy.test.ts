import fc from 'fast-check';
import type { NotificationItem } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { importReviewTitle, notificationStatus } from './notification-copy';

const uk = getDictionary('uk');

function notification(overrides: Partial<NotificationItem>): NotificationItem {
  return {
    id: 'n',
    trigger: 'release',
    payload: null,
    isRead: false,
    createdAt: '2026-11-15T10:00:00Z',
    mediaSummary: { id: 'm', type: 'movie', title: 'Анора', slug: 'anora', poster: null },
    ...overrides,
  };
}

const status = (overrides: Partial<NotificationItem>) =>
  notificationStatus(notification(overrides), uk, 'uk');

const SHOW = {
  id: 'm',
  type: 'show',
  title: 'Бог війни',
  slug: 'boh-viyny',
  poster: null,
} as const;

describe('notification status', () => {
  it('formats the episode code the way the rest of the app does', () => {
    expect(status({ trigger: 'new_episode', payload: { episodeKey: 'S4E3' } })).toBe(
      'Вийшла серія С4 · Е3',
    );
  });

  it('gives the announced date instead of saying a date was announced', () => {
    expect(
      status({ trigger: 'status_changed', payload: { airDate: '2027-03-12' }, mediaSummary: SHOW }),
    ).toBe('Премʼєра 12 березня');
    expect(status({ trigger: 'status_changed', payload: { airDate: '2027-03-12' } })).toBe(
      'Вихід 12 березня',
    );
  });

  it('says a date was announced when the date is missing', () => {
    expect(status({ trigger: 'status_changed', mediaSummary: SHOW })).toBe(
      'Оголошено дату премʼєри',
    );
    expect(status({ trigger: 'status_changed' })).toBe('Оголошено дату виходу');
  });

  it('announces the premiere of a show', () => {
    expect(status({ trigger: 'premiere', payload: { episodeKey: 'S1E1' } })).toBe(
      'Премʼєра серіалу',
    );
  });

  it('says how many episodes came out when the premiere drops several at once', () => {
    expect(status({ trigger: 'premiere', payload: { episodeKey: 'S1E8' } })).toBe(
      'Премʼєра: серії 1–8',
    );
  });

  it('names the season when it is known', () => {
    expect(status({ trigger: 'new_season', payload: { seasonNumber: 4 } })).toBe(
      'Повернувся сезон 4',
    );
    expect(status({ trigger: 'new_season' })).toBe('Повертається новий сезон');
  });

  it('names the country of a cinema release', () => {
    const release = (releaseCountry: string | null) =>
      status({ payload: { releaseKind: 'theatrical', releaseCountry } });
    expect(release('UA')).toBe('Уже в кіно');
    expect(release('US')).toBe('Премʼєра в США');
    expect(release('GB')).toBe('Світова премʼєра');
    expect(release(null)).toBe('Світова премʼєра');
  });

  it('calls a digital release a digital release, never a home viewing', () => {
    expect(
      status({
        trigger: 'on_streaming',
        payload: { releaseKind: 'digital', releaseCountry: 'US' },
      }),
    ).toBe('Уже онлайн у США');
    expect(status({ payload: { releaseKind: 'digital', releaseCountry: null } })).toBe(
      'Уже онлайн',
    );
  });

  it('keeps the plain wording for notifications without release details', () => {
    expect(status({})).toBe('Уже в кіно');
    expect(status({ trigger: 'on_streaming' })).toBe('Уже онлайн');
  });

  it('never repeats the title, which the row already shows', () => {
    const triggers: NotificationItem['trigger'][] = [
      'release',
      'on_streaming',
      'new_season',
      'new_episode',
      'status_changed',
      'premiere',
      'person_new_work',
    ];
    fc.assert(
      fc.property(
        fc.constantFrom(...triggers),
        fc.option(fc.integer({ min: 1, max: 30 }), { nil: undefined }),
        fc.option(fc.integer({ min: 1, max: 30 }), { nil: undefined }),
        (trigger, season, episode) => {
          const episodeKey = season && episode ? `S${season}E${episode}` : undefined;
          const text = status({ trigger, payload: { seasonNumber: season, episodeKey } });
          expect(text).not.toContain('Анора');
          expect(text).not.toMatch(/\{\w+\}/);
        },
      ),
    );
  });

  describe('new work by followed people', () => {
    type Role = NonNullable<NotificationItem['people']>[number]['groups'][number];

    const person = (name: string, groups: Role[] = ['acting']) => ({
      tmdbId: 1,
      name,
      slug: 'x',
      profile: null,
      groups,
    });

    const newWork = (people: ReturnType<typeof person>[], peopleCount = people.length) =>
      status({ trigger: 'person_new_work', people, peopleCount });

    it.each([
      [['acting'], 'Нова роль: Тімоті Шаламе'],
      [['directing'], 'Режисура: Тімоті Шаламе'],
      [['writing'], 'Сценарій: Тімоті Шаламе'],
      [['creator'], 'Новий серіал: Тімоті Шаламе'],
    ] as const)('names the role %p of the followed person', (groups, expected) => {
      expect(newWork([person('Тімоті Шаламе', [...groups])])).toBe(expected);
    });

    it('names the main role when the person has several on the title', () => {
      expect(newWork([person('Дені Вільнев', ['acting', 'directing', 'writing'])])).toBe(
        'Режисура: Дені Вільнев',
      );
      expect(newWork([person('Вінс Ґілліґан', ['directing', 'creator'])])).toBe(
        'Новий серіал: Вінс Ґілліґан',
      );
    });

    it('says only that there is a new project when the role is not known', () => {
      expect(newWork([person('Крістофер Нолан', [])])).toBe('Новий проєкт: Крістофер Нолан');
    });

    it('counts the other followed people in the title', () => {
      expect(newWork([person('Дені Вільнев', ['directing']), person('Тімоті Шаламе')], 2)).toBe(
        'Режисура: Дені Вільнев і ще 1',
      );
    });

    it('falls back when the user no longer follows anyone in the title', () => {
      expect(newWork([], 0)).toBe('Новий проєкт людини, за якою ви стежите');
    });

    it('writes the same roles in English', () => {
      const en = getDictionary('en');
      const item = notification({
        trigger: 'person_new_work',
        people: [person('Denis Villeneuve', ['directing']), person('Timothée Chalamet')],
        peopleCount: 3,
      });

      expect(notificationStatus(item, en, 'en')).toBe('Directing: Denis Villeneuve · and 2 more');
    });
  });

  describe('import review', () => {
    const importReview = (missingTitles: number, showsWithoutProgress: number) =>
      notification({
        trigger: 'import_review',
        payload: { importSource: 'kinorium', missingTitles, showsWithoutProgress },
        mediaSummary: null,
      });

    it('adds both kinds into one count when both wait', () => {
      expect(notificationStatus(importReview(37, 12), uk, 'uk')).toBe('49 назв чекають розбору');
    });

    it('names titles that were not found when only those wait', () => {
      expect(notificationStatus(importReview(37, 0), uk, 'uk')).toBe('Не знайшли 37 назв');
      expect(notificationStatus(importReview(1, 0), uk, 'uk')).toBe('Не знайшли 1 назву');
      expect(notificationStatus(importReview(3, 0), uk, 'uk')).toBe('Не знайшли 3 назви');
    });

    it('names shows without progress when only those wait', () => {
      expect(notificationStatus(importReview(0, 12), uk, 'uk')).toBe(
        'У 12 серіалах не знаємо, де ви зупинилися',
      );
      expect(notificationStatus(importReview(0, 21), uk, 'uk')).toBe(
        'У 21 серіалі не знаємо, де ви зупинилися',
      );
    });

    it('always says how many items wait, in both languages', () => {
      const en = getDictionary('en');
      fc.assert(
        fc.property(fc.nat({ max: 3000 }), fc.nat({ max: 3000 }), (missing, shows) => {
          fc.pre(missing + shows > 0);
          const expected = String(missing > 0 && shows > 0 ? missing + shows : missing || shows);
          for (const [dict, locale] of [
            [uk, 'uk'],
            [en, 'en'],
          ] as const) {
            const text = notificationStatus(importReview(missing, shows), dict, locale);
            expect(text.replace(/\D/g, '')).toBe(expected);
          }
        }),
      );
    });

    it('titles the row with the source of the import', () => {
      expect(importReviewTitle(importReview(1, 0), uk)).toBe('Імпорт з Кіноріуму');
      expect(
        importReviewTitle(
          notification({ trigger: 'import_review', payload: { importSource: 'imdb' } }),
          uk,
        ),
      ).toBe('Імпорт з IMDb');
    });

    it('uses a neutral title when the import mixed several sources', () => {
      const item = notification({
        trigger: 'import_review',
        payload: { missingTitles: 40, showsWithoutProgress: 3 },
        mediaSummary: null,
      });
      expect(importReviewTitle(item, uk)).toBe('Ваш імпорт');
      expect(importReviewTitle(item, getDictionary('en'))).toBe('Your import');
      expect(notificationStatus(item, uk, 'uk')).toBe('43 назви чекають розбору');
    });

    it('falls back to a plain title for a source it does not know', () => {
      const item = notification({
        trigger: 'import_review',
        payload: { importSource: 'trakt', missingTitles: 2 },
        mediaSummary: null,
      });
      expect(importReviewTitle(item, uk)).toBe('Ваш імпорт');
    });
  });
});

describe('review reply status', () => {
  const reply = {
    reviewId: 'review-1',
    replyId: 'reply-1',
    actor: { id: 'u', username: 'andrii', avatarUrl: null, anonymous: false },
    othersCount: 0,
    excerpt: null,
    hasSpoiler: false,
    firstUnreadReplyId: null,
    threadMuted: false,
  };

  it('tells a review author about a reply to the review', () => {
    expect(status({ trigger: 'review_reply', reply: { ...reply, reason: 'your_review' } })).toBe(
      'Нова відповідь на ваш відгук',
    );
  });

  it('tells a reply author that someone answered them', () => {
    expect(status({ trigger: 'review_reply', reply: { ...reply, reason: 'your_reply' } })).toBe(
      'Вам відповіли в обговоренні',
    );
  });
});

describe('review reaction status', () => {
  const reaction = {
    reviewId: 'review-1',
    actor: { username: 'andrii', avatarUrl: null, anonymous: false },
    othersCount: 0,
    reactions: ['heart' as const],
    excerpt: null,
    threadMuted: false,
  };

  it('tells whether the reaction is to the review or to a reply', () => {
    expect(status({ trigger: 'review_reaction', reaction: { ...reaction, replyId: null } })).toBe(
      'Нова реакція на ваш відгук',
    );
    expect(status({ trigger: 'review_reaction', reaction: { ...reaction, replyId: 'a-1' } })).toBe(
      'Нова реакція на вашу відповідь',
    );
  });
});
