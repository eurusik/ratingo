import { VideoSiteEnum, VideoTypeEnum } from '@/common/enums/video.enum';

import { SITE_LANGUAGE } from '../constants/language.constants';
import { OverrideState } from '../constants/override.constants';
import { MAX_SHOWN_TRAILERS } from '../constants/trailer.constants';
import type { TrailerOverride } from '../entities/stored-override.entity';
import type {
  SourceVideo,
  TrailerSummary,
  TrailerText,
  TrailerValue,
} from '../entities/trailer.entity';

import { decodeTrailer, encodeTrailer } from './trailer-value.policy';

const ITEM_PREFIX = 'youtube:';

export type TrailerEdits = ReadonlyMap<string, TrailerValue>;

export interface TrailerSources {
  source: readonly SourceVideo[];
  edits: TrailerEdits;
  originalLanguage: string | null;
}

export interface TrailerLists {
  shown: TrailerSummary[];
  hidden: TrailerSummary[];
}

export function toTrailerItemKey(key: string): string {
  return `${ITEM_PREFIX}${key}`;
}

export function toYoutubeKey(itemKey: string): string {
  return itemKey.slice(ITEM_PREFIX.length);
}

export function readTrailerEdits(overrides: readonly TrailerOverride[]): TrailerEdits {
  return new Map(
    overrides.flatMap(({ state, itemKey, value }) => {
      const edit = state === OverrideState.ACTIVE ? decodeTrailer(value) : null;
      return edit ? [[toYoutubeKey(itemKey), edit] as const] : [];
    }),
  );
}

export function materializeTrailers({
  source,
  edits,
  originalLanguage,
}: TrailerSources): SourceVideo[] {
  if (edits.size === 0) return [...source];
  const fromSource = keepFirstOfEachKey(source);
  const shown = fromSource.flatMap((video) => {
    const edit = findEdit(edits, video);
    if (!edit) return video;
    return edit.isHidden ? [] : { ...video, name: edit.name, language: edit.language };
  });
  const added = [...edits].flatMap(([key, edit]) =>
    edit.isAdded && !edit.isHidden && !findSourceVideo(source, key) ? toAddedVideo(key, edit) : [],
  );
  const languagesFirst = [SITE_LANGUAGE, originalLanguage];
  const rankOf = ({ language }: SourceVideo): number => {
    const rank = languagesFirst.indexOf(language);
    return rank === -1 ? languagesFirst.length : rank;
  };
  const arranged = [...shown, ...added].sort((a, b) => rankOf(a) - rankOf(b));
  return dropExtraOfSource(arranged, edits);
}

export function listTrailers(sources: TrailerSources): TrailerLists {
  const { source, edits } = sources;
  const summarize = (key: string, text: TrailerText): TrailerSummary => {
    const edit = edits.get(key);
    const video = findSourceVideo(source, key);
    return {
      key,
      name: text.name,
      language: text.language,
      isAdded: edit?.isAdded ?? false,
      isEdited: edit !== undefined && !edit.isAdded && video !== null && !isSameText(edit, video),
    };
  };
  return {
    shown: keepFirstOfEachKey(materializeTrailers(sources))
      .filter(isOnYoutube)
      .map((video) => summarize(video.key, video)),
    hidden: [...edits]
      .filter(([key, edit]) => edit.isHidden && (edit.isAdded || findSourceVideo(source, key)))
      .map(([key, edit]) => summarize(key, edit)),
  };
}

export function findSourceVideo(source: readonly SourceVideo[], key: string): SourceVideo | null {
  return source.find((video) => isOnYoutube(video) && video.key === key) ?? null;
}

export function readSourceTrailer(source: readonly SourceVideo[], key: string): string | null {
  const video = findSourceVideo(source, key);
  return (
    video &&
    encodeTrailer({ isAdded: false, isHidden: false, name: video.name, language: video.language })
  );
}

export function isSameText(a: TrailerText, b: TrailerText): boolean {
  return a.name === b.name && a.language === b.language;
}

export function isSameVideoList(a: readonly SourceVideo[], b: readonly SourceVideo[]): boolean {
  return a.length === b.length && a.every((video, index) => isSameVideo(video, b[index]));
}

function isSameVideo(a: SourceVideo, b: SourceVideo): boolean {
  return (
    isSameText(a, b) &&
    a.key === b.key &&
    a.site === b.site &&
    a.type === b.type &&
    a.official === b.official &&
    a.country === b.country
  );
}

function isOnYoutube({ site }: SourceVideo): boolean {
  return site === VideoSiteEnum.YOUTUBE;
}

function findEdit(edits: TrailerEdits, video: SourceVideo): TrailerValue | undefined {
  return isOnYoutube(video) ? edits.get(video.key) : undefined;
}

function toAddedVideo(key: string, { name, language }: TrailerText): SourceVideo {
  return {
    key,
    name,
    site: VideoSiteEnum.YOUTUBE,
    type: VideoTypeEnum.TRAILER,
    official: false,
    language,
  };
}

function keepFirstOfEachKey(videos: readonly SourceVideo[]): SourceVideo[] {
  const seen = new Set<string>();
  return videos.filter(({ site, key }) => {
    const id = `${site}:${key}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function dropExtraOfSource(videos: readonly SourceVideo[], edits: TrailerEdits): SourceVideo[] {
  let extra = videos.length - MAX_SHOWN_TRAILERS;
  return videos.reduceRight<SourceVideo[]>((kept, video) => {
    if (extra > 0 && !findEdit(edits, video)?.isAdded) {
      extra -= 1;
      return kept;
    }
    return [video, ...kept];
  }, []);
}
