import {
  PUSH_BANNER,
  type PushBannerContent,
} from '@/modules/user-actions/domain/push/push-banner';
import type {
  PushReply,
  PushTitle,
} from '@/modules/user-actions/domain/push/push-candidate.entity';
import {
  PUSH_LOCALE,
  type PushLocale,
} from '@/modules/user-actions/domain/push/push-device.entity';

import { PUSH_TEXTS, type PushTexts } from './push-texts';

const TITLE_PREFIX_LENGTH = 30;
const REPLY_LENGTH = 140;
const TITLES_IN_BODY = 3;
const ELLIPSIS = '…';

export interface PushCopy {
  title: string;
  body: string;
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name]));
}

export function shortenAtWord(text: string, maxLength: number): string {
  const chars = Array.from(text.replace(/\s+/g, ' ').trim());
  if (chars.length <= maxLength) return chars.join('');
  const kept = chars.slice(0, maxLength - ELLIPSIS.length).join('');
  const endsAtWord = chars[maxLength - ELLIPSIS.length] === ' ';
  const lastSpace = kept.lastIndexOf(' ');
  const whole = endsAtWord || lastSpace <= 0 ? kept : kept.slice(0, lastSpace);
  return whole.replace(/[\s,.:;!?–—-]+$/u, '') + ELLIPSIS;
}

function nameOf(title: PushTitle, locale: PushLocale): string {
  return locale === PUSH_LOCALE.EN ? (title.englishTitle ?? title.title) : title.title;
}

function prefixed(title: PushTitle, text: string, locale: PushLocale): string {
  return `${shortenAtWord(nameOf(title, locale), TITLE_PREFIX_LENGTH)}: ${text}`;
}

function listed(titles: readonly PushTitle[], texts: PushTexts, locale: PushLocale): string {
  const names = titles.slice(0, TITLES_IN_BODY).map((title) => nameOf(title, locale));
  const hidden = titles.length - names.length;
  const joined = names.join(', ');
  return hidden > 0 ? fill(texts.andMore, { titles: joined, count: hidden }) : joined;
}

function replyText({ hasSpoiler, content }: PushReply, texts: PushTexts): string {
  return hasSpoiler ? texts.replyWithSpoiler : shortenAtWord(content, REPLY_LENGTH);
}

function threadBody(
  { title, reply, othersCount }: Extract<PushBannerContent, { kind: 'thread' }>,
  texts: PushTexts,
  locale: PushLocale,
): string {
  if (!reply.actorUsername) return nameOf(title, locale);
  const template = othersCount > 0 ? texts.fromPersonAndOthers : texts.fromPerson;
  return prefixed(title, fill(template, { name: reply.actorUsername, count: othersCount }), locale);
}

export function pushCopy(content: PushBannerContent, locale: PushLocale): PushCopy {
  const texts = PUSH_TEXTS[locale];
  switch (content.kind) {
    case PUSH_BANNER.REPLY: {
      const { title, reply } = content;
      return {
        title: reply.actorUsername
          ? fill(texts.replyFrom, { name: reply.actorUsername })
          : texts.reply,
        body: prefixed(title, replyText(reply, texts), locale),
      };
    }
    case PUSH_BANNER.THREAD:
      return {
        title: fill(texts.replies, { count: content.repliesCount }),
        body: threadBody(content, texts, locale),
      };
    case PUSH_BANNER.THREADS:
      return {
        title: fill(texts.replies, { count: content.repliesCount }),
        body: listed(content.titles, texts, locale),
      };
    case PUSH_BANNER.RELEASE:
      return {
        title: nameOf(content.title, locale),
        body: fill(texts.release[content.release.kind], { ...content.release }),
      };
    case PUSH_BANNER.RELEASES:
      return {
        title: content.hasMovies ? texts.newReleases : texts.newEpisodes,
        body: listed(content.titles, texts, locale),
      };
  }
}
