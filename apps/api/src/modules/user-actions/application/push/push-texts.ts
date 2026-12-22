import {
  type PushLocale,
  PUSH_LOCALE,
} from '@/modules/user-actions/domain/push/push-device.entity';

const ENGLISH = {
  personReplied: '{name} replied',
  peopleReplied: '{name} and {count} more replied',
  reply: 'New reply',
  replies: 'New replies: {count}',
  replyWithSpoiler: 'reply with a spoiler',
  andMore: '{titles} and {count} more',
  newEpisodes: 'New episodes',
  newReleases: 'New releases',
  release: {
    season: 'Season {season} is back',
    season_unknown: 'A new season is back',
    episode: 'Episode S{season} E{episode} is out',
    episodes: 'Episodes {first}–{last} of season {season} are out',
    episode_unknown: 'A new episode is out',
    premiere: 'Series premiere',
    premiere_batch: 'Premiere: episodes 1–{last}',
    cinema: 'Now in cinemas',
    cinema_us: 'Out in the US',
    cinema_world: 'World premiere',
    digital: 'Out on digital',
    digital_us: 'Out on digital in the US',
  },
};

export type PushTexts = typeof ENGLISH;

const UKRAINIAN: PushTexts = {
  personReplied: '{name} відповідає',
  peopleReplied: '{name} і ще {count} відповіли',
  reply: 'Нова відповідь',
  replies: 'Нові відповіді: {count}',
  replyWithSpoiler: 'відповідь зі спойлером',
  andMore: '{titles} і ще {count}',
  newEpisodes: 'Нові серії',
  newReleases: 'Вийшло нове',
  release: {
    season: 'Повернувся сезон {season}',
    season_unknown: 'Повернувся новий сезон',
    episode: 'Вийшла серія С{season} Е{episode}',
    episodes: 'Вийшли серії {first}–{last} сезону {season}',
    episode_unknown: 'Вийшла нова серія',
    premiere: 'Премʼєра серіалу',
    premiere_batch: 'Премʼєра: серії 1–{last}',
    cinema: 'Уже в кіно',
    cinema_us: 'Премʼєра в США',
    cinema_world: 'Світова премʼєра',
    digital: 'Уже онлайн',
    digital_us: 'Уже онлайн у США',
  },
};

export const PUSH_TEXTS: Record<PushLocale, PushTexts> = {
  [PUSH_LOCALE.UK]: UKRAINIAN,
  [PUSH_LOCALE.EN]: ENGLISH,
};
