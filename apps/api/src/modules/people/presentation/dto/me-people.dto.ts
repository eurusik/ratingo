import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

import { OffsetPaginationMetaDto } from '@/common/dtos';
import { ImageDto } from '@/common/dtos/image.dto';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';

const MAX_TMDB_ID = 2_147_483_647;

export class PersonTmdbIdParamDto {
  @ApiProperty({ example: 6193, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TMDB_ID)
  tmdbId: number;
}

export class FollowPersonRequestDto {
  @ApiPropertyOptional({
    enum: CREDIT_GROUP_VALUES,
    isArray: true,
    nullable: true,
    description: 'Roles to be notified about; omitted or null means all roles',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CREDIT_GROUP_VALUES.length)
  @ArrayUnique()
  @IsIn(CREDIT_GROUP_VALUES, { each: true })
  notifyGroups?: CreditGroup[] | null;
}

export class FollowPersonResponseDto {
  @ApiProperty({ example: true })
  isFollowing: true;

  @ApiProperty({ enum: CREDIT_GROUP_VALUES, isArray: true, nullable: true, type: [String] })
  notifyGroups: CreditGroup[] | null;
}

export class UnfollowPersonResponseDto {
  @ApiProperty({ example: false })
  isFollowing: false;
}

export class FollowedPersonIdsResponseDto {
  @ApiProperty({ type: [Number], example: [6193, 287] })
  tmdbIds: number[];
}

export class UpcomingTitleSummaryDto {
  @ApiProperty({ enum: MediaType })
  mediaType: MediaType;

  @ApiProperty({ example: 603 })
  tmdbId: number;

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

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Slug when the title is in our catalog',
  })
  slug: string | null;
}

export class FollowedPersonProgressDto {
  @ApiProperty({ example: 4 })
  seen: number;

  @ApiProperty({ example: 40 })
  total: number;

  @ApiProperty({ example: 12 })
  inCatalog: number;
}

export class FollowedPersonDto {
  @ApiProperty({ example: 6193 })
  tmdbId: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  profile: ImageDto | null;

  @ApiProperty({ example: '2026-12-01T10:00:00.000Z' })
  followedAt: Date;

  @ApiProperty({ enum: CREDIT_GROUP_VALUES, isArray: true, nullable: true, type: [String] })
  notifyGroups: CreditGroup[] | null;

  @ApiProperty({ type: UpcomingTitleSummaryDto, nullable: true })
  nextUpcoming: UpcomingTitleSummaryDto | null;

  @ApiProperty({ type: FollowedPersonProgressDto })
  progress: FollowedPersonProgressDto;
}

export class PaginatedFollowedPeopleResponseDto {
  @ApiProperty({ type: FollowedPersonDto, isArray: true })
  data: FollowedPersonDto[];

  @ApiProperty({ type: OffsetPaginationMetaDto })
  meta: OffsetPaginationMetaDto;
}

export class PersonGroupProgressDto {
  @ApiProperty({ enum: CREDIT_GROUP_VALUES })
  group: CreditGroup;

  @ApiProperty({ example: 3 })
  seen: number;

  @ApiProperty({ example: 1 })
  inProgress: number;

  @ApiProperty({ example: 20 })
  total: number;

  @ApiProperty({ example: 8 })
  inCatalog: number;
}

export class NextToWatchDto {
  @ApiProperty({ enum: MediaType })
  mediaType: MediaType;

  @ApiProperty({ example: 603 })
  tmdbId: number;

  @ApiProperty({ format: 'uuid' })
  mediaItemId: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster: ImageDto | null;

  @ApiProperty({ example: '1999-03-31' })
  releaseDate: string;
}

export class PersonProgressResponseDto {
  @ApiProperty({ type: PersonGroupProgressDto, isArray: true })
  groups: PersonGroupProgressDto[];

  @ApiProperty({ type: NextToWatchDto, nullable: true })
  nextToWatch: NextToWatchDto | null;
}

export class UpcomingPersonDto {
  @ApiProperty({ example: 6193 })
  tmdbId: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  profile: ImageDto | null;

  @ApiProperty({ enum: CREDIT_GROUP_VALUES, isArray: true, type: [String] })
  creditGroups: CreditGroup[];

  @ApiProperty({ type: String, nullable: true })
  character: string | null;
}

export class UpcomingTitleDto extends UpcomingTitleSummaryDto {
  @ApiProperty({ type: UpcomingPersonDto, isArray: true })
  people: UpcomingPersonDto[];
}

export class PaginatedUpcomingTitlesResponseDto {
  @ApiProperty({ type: UpcomingTitleDto, isArray: true })
  data: UpcomingTitleDto[];

  @ApiProperty({ type: OffsetPaginationMetaDto })
  meta: OffsetPaginationMetaDto;
}
