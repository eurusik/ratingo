import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { IsIn, IsOptional, IsString, IsTimeZone, Matches, MaxLength } from 'class-validator';

import {
  COMPARISON_BASIS_VALUES,
  type ComparisonBasis,
  DEFAULT_WATCH_TIME_ZONE,
  WATCH_PERIOD_VALUES,
  type WatchPeriodMode,
} from '@/modules/user-media/domain/constants/watch-stats.constants';

import { MeUserMediaSummaryDto } from './me-lists.dto';

const LONGEST_PERIOD_KEY = 'YYYY-MM';
const TIME_ZONE_MAX_LENGTH = 64;
const ZONE_NAME = /^[A-Za-z]/;

export class WatchStatsQueryDto {
  @ApiProperty({ enum: WATCH_PERIOD_VALUES })
  @IsIn(WATCH_PERIOD_VALUES)
  period!: WatchPeriodMode;

  @ApiPropertyOptional({
    type: String,
    example: '2026-12',
    description:
      'YYYY-MM for a month, YYYY for a year, absent for all time. Left out, the latest period with views is opened',
  })
  @IsOptional()
  @IsString()
  @MaxLength(LONGEST_PERIOD_KEY.length)
  at?: string;

  @ApiPropertyOptional({
    type: String,
    default: DEFAULT_WATCH_TIME_ZONE,
    example: 'Europe/Kyiv',
    description: 'IANA time zone name that days and months are counted in',
  })
  @IsOptional()
  @IsTimeZone()
  @Matches(ZONE_NAME)
  @MaxLength(TIME_ZONE_MAX_LENGTH)
  tz: string = DEFAULT_WATCH_TIME_ZONE;
}

export class WatchPeriodDto {
  @ApiProperty({ enum: WATCH_PERIOD_VALUES })
  mode!: WatchPeriodMode;

  @ApiProperty({ type: String, nullable: true, description: 'Null for all time' })
  key!: string | null;

  @ApiProperty()
  isCurrent!: boolean;

  @ApiProperty({ description: 'Something was watched before this period' })
  hasPrevious!: boolean;

  @ApiProperty()
  hasNext!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The latest month or year with views that have a date',
  })
  latestWatchedKey!: string | null;
}

export class WatchedAmountDto {
  @ApiProperty({ type: 'integer', minimum: 0 })
  count!: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  minutes!: number;

  @ApiProperty({ type: 'integer', minimum: 0, description: 'How many of them were watched again' })
  repeats!: number;
}

export class WatchTotalsDto {
  @ApiProperty({ type: 'integer', minimum: 0 })
  minutes!: number;

  @ApiProperty({ type: WatchedAmountDto })
  movies!: WatchedAmountDto;

  @ApiProperty({ type: WatchedAmountDto })
  episodes!: WatchedAmountDto;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Movies and episodes of unknown length: counted, but not in the minutes',
  })
  untimed!: number;
}

export class WatchComparisonDto {
  @ApiProperty({ description: 'The month or year before' })
  key!: string;

  @ApiProperty({
    enum: COMPARISON_BASIS_VALUES,
    description: 'same_days while the period goes on: only the days gone by are compared',
  })
  basis!: ComparisonBasis;

  @ApiProperty({ type: 'integer', minimum: 0 })
  minutes!: number;
}

export class TitleWatchTimeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  mediaItemId!: string;

  @ApiProperty({ type: 'integer', minimum: 0 })
  minutes!: number;

  @ApiProperty({ type: 'integer', minimum: 1, description: 'Episodes, or viewings of a movie' })
  count!: number;

  @ApiProperty({ description: 'Only watched again, no first watch among them' })
  isRepeat!: boolean;
}

export class WatchBucketDto {
  @ApiProperty({ description: 'A day of the month, a month of the year or a year of all time' })
  key!: string;

  @ApiProperty({ type: 'integer', minimum: 0 })
  movies!: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  episodes!: number;

  @ApiProperty({ type: 'integer', minimum: 0 })
  minutes!: number;

  @ApiProperty({
    type: TitleWatchTimeDto,
    isArray: true,
    description: 'Filled for the days of a month, longest first',
  })
  titles!: TitleWatchTimeDto[];
}

export class PeriodTitleDto {
  @ApiProperty({ type: MeUserMediaSummaryDto })
  media!: MeUserMediaSummaryDto;

  @ApiProperty({ type: 'integer', minimum: 0 })
  minutes!: number;

  @ApiProperty({ type: 'integer', minimum: 1, description: 'Episodes, or viewings of a movie' })
  count!: number;

  @ApiProperty({ description: 'Only watched again, no first watch among them' })
  isRepeat!: boolean;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Episodes marked in one go: in the total, but on no day of the month',
  })
  atOnceCount!: number;
}

export class RewatchedTitleDto {
  @ApiProperty({ type: MeUserMediaSummaryDto })
  media!: MeUserMediaSummaryDto;

  @ApiProperty({ type: 'integer', minimum: 1, description: 'Finished repeats in the period' })
  times!: number;
}

export class WatchStatsDto {
  @ApiProperty({ description: 'Nothing has ever been marked as watched' })
  isEmptyHistory!: boolean;

  @ApiProperty({ type: WatchPeriodDto })
  period!: WatchPeriodDto;

  @ApiProperty({ type: WatchTotalsDto })
  totals!: WatchTotalsDto;

  @ApiProperty({
    type: WatchComparisonDto,
    nullable: true,
    description: 'Null for all time and when nothing was watched before',
  })
  comparison!: WatchComparisonDto | null;

  @ApiProperty({ type: WatchBucketDto, isArray: true })
  buckets!: WatchBucketDto[];

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description:
      'Minutes of the total that no bucket has: marked in one go for a month, of unknown date for all time',
  })
  offChartMinutes!: number;

  @ApiProperty({
    type: PeriodTitleDto,
    isArray: true,
    description: 'Longest first: every title of a month, the first five of a year and of all time',
  })
  titles!: PeriodTitleDto[];

  @ApiProperty({ type: RewatchedTitleDto, isArray: true, description: 'Empty for a month' })
  mostRewatched!: RewatchedTitleDto[];
}
