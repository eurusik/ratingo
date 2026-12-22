import {
  type PushLocale,
  PUSH_LOCALE,
} from '@/modules/user-actions/domain/push/push-device.entity';

const ENGLISH = {
  replyFrom: 'New reply from {name}',
  reply: 'New reply',
  replies: 'New replies: {count}',
  replyWithSpoiler: 'reply with a spoiler',
  fromPerson: 'from {name}',
  fromPersonAndOthers: 'from {name} and {count} more',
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
  replyFrom: 'Нова відповідь від {name}',
  reply: 'Нова відповідь',
  replies: 'Нові відповіді: {count}',
  replyWithSpoiler: 'відповідь зі спойлером',
  fromPerson: 'від {name}',
  fromPersonAndOthers: 'від {name} та ще {count}',
  andMore: '{titles} та ще {count}',
  newEpisodes: 'Нові серії',
  newReleases: 'Вийшло нове',
  release: {
    season: 'Повернувся сезон {season}',
    season_unknown: 'Повернувся новий сезон',
    episode: 'Вийшла серія С{season} Е{episode}',
    episodes: 'Вийшли серії {first}–{last} сезону {season}',
    episode_unknown: 'Вийшла нова серія',
    premiere: 'Прем’єра серіалу',
    premiere_batch: 'Прем’єра: серії 1–{last}',
    cinema: 'Уже в кіно',
    cinema_us: 'Прем’єра в США',
    cinema_world: 'Світова прем’єра',
    digital: 'Уже в цифровому релізі',
    digital_us: 'Цифровий реліз у США',
  },
};

export const PUSH_TEXTS: Record<PushLocale, PushTexts> = {
  [PUSH_LOCALE.UK]: UKRAINIAN,
  [PUSH_LOCALE.EN]: ENGLISH,
};
