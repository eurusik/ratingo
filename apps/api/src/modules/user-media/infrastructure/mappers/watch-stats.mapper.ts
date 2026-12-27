import { type MediaType } from '@/common/enums/media-type.enum';
import {
  type TitleRewatch,
  type WatchMark,
} from '@/modules/user-media/domain/entities/watch-stats.entity';

export type WatchMarkRow = {
  media_item_id: string;
  type: string;
  day: string;
  is_day_only: boolean;
  date_known: boolean;
  is_repeat: boolean;
  count: number;
  minutes: number;
  untimed: number;
};

export type TitleRewatchRow = {
  media_item_id: string;
  day: string;
  date_known: boolean;
};

export function toWatchMark(row: WatchMarkRow): WatchMark {
  return {
    mediaItemId: row.media_item_id,
    type: row.type as MediaType,
    day: row.day,
    isDayOnly: row.is_day_only,
    isDateKnown: row.date_known,
    isRepeat: row.is_repeat,
    count: row.count,
    minutes: row.minutes,
    untimed: row.untimed,
  };
}

export function toTitleRewatch(row: TitleRewatchRow): TitleRewatch {
  return {
    mediaItemId: row.media_item_id,
    day: row.day,
    isDateKnown: row.date_known,
  };
}
