import { type MediaType } from '@/common/enums/media-type.enum';
import {
  type TitleRewatch,
  type WatchMark,
} from '@/modules/user-media/domain/entities/watch-stats.entity';

export type WatchMarkRow = {
  media_item_id: string;
  type: string;
  watched_at_ms: number;
  is_day_only: boolean;
  date_known: boolean;
  is_repeat: boolean;
  count: number;
  minutes: number;
  untimed: number;
};

export type TitleRewatchRow = {
  media_item_id: string;
  watched_at_ms: number;
  date_known: boolean;
};

type DayOf = (date: Date) => string;

export function toWatchMark(row: WatchMarkRow, dayOf: DayOf): WatchMark {
  return {
    mediaItemId: row.media_item_id,
    type: row.type as MediaType,
    day: dayOf(new Date(row.watched_at_ms)),
    isDayOnly: row.is_day_only,
    isDateKnown: row.date_known,
    isRepeat: row.is_repeat,
    count: row.count,
    minutes: row.minutes,
    untimed: row.untimed,
  };
}

export function toTitleRewatch(row: TitleRewatchRow, dayOf: DayOf): TitleRewatch {
  return {
    mediaItemId: row.media_item_id,
    day: dayOf(new Date(row.watched_at_ms)),
    isDateKnown: row.date_known,
  };
}
