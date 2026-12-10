import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, Max, Min } from 'class-validator';

import { ImageDto } from '@/common/dtos/image.dto';
import { OffsetPaginationMetaDto } from '@/common/dtos/pagination.dto';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';
import {
  WORK_EVENT_KIND,
  type WorkEventKind,
} from '@/modules/people/domain/constants/work-event-kind';
import {
  EVENT_FEED_CANDIDATE_LIMIT,
  EVENT_FEED_DEFAULT_LIMIT,
  EVENT_FEED_MAX_LIMIT,
} from '@/modules/people/domain/constants/work-event.constants';

export class PersonEventFeedQueryDto {
  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-12-01T00:00:00.000Z',
    description: 'Only events after this moment; the follow date always applies',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  since?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: EVENT_FEED_MAX_LIMIT,
    default: EVENT_FEED_DEFAULT_LIMIT,
    description: 'Titles to return',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(EVENT_FEED_MAX_LIMIT)
  limit?: number;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: EVENT_FEED_CANDIDATE_LIMIT,
    default: 0,
    description: 'Titles to skip',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(EVENT_FEED_CANDIDATE_LIMIT)
  offset?: number;
}

export class PersonEventFeedMediaDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  slug: string;
}

export class PersonEventFeedPersonDto {
  @ApiProperty({ example: 6193 })
  tmdbId: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  profile: ImageDto | null;

  @ApiProperty({ enum: CREDIT_GROUP_VALUES, isArray: true, type: [String] })
  groups: CreditGroup[];

  @ApiProperty({ type: [String], example: ['Director'] })
  jobs: string[];

  @ApiProperty({ type: String, nullable: true })
  character: string | null;
}

export class PersonEventFeedItemDto {
  @ApiProperty({ enum: Object.values(WORK_EVENT_KIND), example: WORK_EVENT_KIND.ANNOUNCED })
  kind: WorkEventKind;

  @ApiProperty({ example: '2026-12-09T04:31:00.000Z' })
  occurredAt: Date;

  @ApiProperty({ enum: MediaType })
  mediaType: MediaType;

  @ApiProperty({ example: 603 })
  titleTmdbId: number;

  @ApiProperty()
  title: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster: ImageDto | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2027-05-21',
    description: 'Null means TBA',
  })
  releaseDate: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'In Production' })
  titleStatus: string | null;

  @ApiProperty({
    type: PersonEventFeedMediaDto,
    nullable: true,
    description: 'Set when the title is in our catalog',
  })
  media: PersonEventFeedMediaDto | null;

  @ApiProperty({ type: PersonEventFeedPersonDto, isArray: true })
  people: PersonEventFeedPersonDto[];
}

export class PersonEventFeedResponseDto {
  @ApiProperty({ type: PersonEventFeedItemDto, isArray: true })
  data: PersonEventFeedItemDto[];

  @ApiProperty({ type: OffsetPaginationMetaDto })
  meta: OffsetPaginationMetaDto;
}
