import type { NotificationItem } from '@/shared/api';
import type { Dictionary } from '@/shared/i18n';
import { interpolate } from '@/shared/i18n';

function seasonOf(item: NotificationItem): number | undefined {
  return item.payload?.seasonNumber ?? undefined;
}

type NotificationTexts = Dictionary['notifications']['status'];

const EPISODE_KEY = /^S(\d+)E(\d+)$/i;
const FIRST_EPISODE_NUMBER = 1;

type EpisodeNumbers = Record<'season' | 'episode', number>;

function parseEpisodeKey(episodeKey: string | undefined): EpisodeNumbers | undefined {
  const match = episodeKey ? EPISODE_KEY.exec(episodeKey) : null;
  return match ? { season: Number(match[1]), episode: Number(match[2]) } : undefined;
}

function premiereText(item: NotificationItem, text: NotificationTexts): string {
  const last = parseEpisodeKey(item.payload?.episodeKey)?.episode;
  if (last === undefined || last <= FIRST_EPISODE_NUMBER) return text.premiere;
  return interpolate(text.premiere_batch, { last });
}

function episodeLabel(episodeKey: string | undefined, dict: Dictionary): string {
  const numbers = parseEpisodeKey(episodeKey);
  return numbers ? interpolate(dict.episodes.episodeCode, numbers) : (episodeKey ?? '');
}

const HOME_COUNTRY = 'UA';
const US_COUNTRY = 'US';

function releaseText(item: NotificationItem, text: NotificationTexts): string {
  const kind = item.payload?.releaseKind;
  const country = item.payload?.releaseCountry;
  const isDigital = kind ? kind === 'digital' : item.trigger === 'on_streaming';
  if (isDigital) return country === US_COUNTRY ? text.on_streaming_us : text.on_streaming;
  if (!kind || country === HOME_COUNTRY) return text.release;
  return country === US_COUNTRY ? text.release_us : text.release_world;
}

function formatDay(locale: string, isoDate: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(
    new Date(isoDate),
  );
}

function announcedDateText(
  item: NotificationItem,
  text: NotificationTexts,
  locale: string,
): string {
  const isShow = item.mediaSummary.type === 'show';
  const airDate = item.payload?.airDate;
  if (!airDate) return isShow ? text.status_changed_show : text.status_changed;
  return interpolate(isShow ? text.premiereDate : text.airDate, {
    date: formatDay(locale, airDate),
  });
}

type NotifiedPerson = NonNullable<NotificationItem['people']>[number];
type NotifiedRole = NotifiedPerson['groups'][number];

const ROLE_PRIORITY: readonly NotifiedRole[] = ['creator', 'directing', 'writing', 'acting'];

const ROLE_TEXT: Record<NotifiedRole, (text: NotificationTexts) => string> = {
  acting: (text) => text.person_new_work_acting,
  directing: (text) => text.person_new_work_directing,
  writing: (text) => text.person_new_work_writing,
  creator: (text) => text.person_new_work_creator,
};

function personWorkText(person: NotifiedPerson, text: NotificationTexts): string {
  const role = ROLE_PRIORITY.find((group) => person.groups.includes(group));
  const template = role ? ROLE_TEXT[role](text) : text.person_new_work;
  return interpolate(template, { name: person.name });
}

function personNewWorkText(item: NotificationItem, text: NotificationTexts): string {
  const [first] = item.people ?? [];
  if (!first) return text.person_new_work_unknown;
  const status = personWorkText(first, text);
  const others = (item.peopleCount ?? 1) - 1;
  return others > 0 ? interpolate(text.person_new_work_more, { status, count: others }) : status;
}

export function notificationStatus(
  item: NotificationItem,
  dict: Dictionary,
  locale: string,
): string {
  const text = dict.notifications.status;
  switch (item.trigger) {
    case 'release':
    case 'on_streaming':
      return releaseText(item, text);
    case 'new_season': {
      const season = seasonOf(item);
      return season === undefined
        ? text.new_season_unknown
        : interpolate(text.new_season, { season });
    }
    case 'premiere':
      return premiereText(item, text);
    case 'status_changed':
      return announcedDateText(item, text, locale);
    case 'new_episode':
      return interpolate(text.new_episode, {
        code: episodeLabel(item.payload?.episodeKey, dict),
      });
    case 'person_new_work':
      return personNewWorkText(item, text);
  }
}
