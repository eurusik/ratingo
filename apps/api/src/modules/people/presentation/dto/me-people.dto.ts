import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
} from 'class-validator';

import { OffsetPaginationMetaDto } from '@/common/dtos';
import { ImageDto } from '@/common/dtos/image.dto';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';

import { PersonEventFeedMediaDto } from './person-event-feed.dto';

export class FollowPersonRequestDto {
  @ApiPropertyOptional({
    enum: CREDIT_GROUP_VALUES,
    isArray: true,
    nullable: true,
    description:
      'Roles to be notified about. Null means all roles. Omitted keeps the roles of an existing follow and means all roles for a new one',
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

export class PersonFollowDto {
  @ApiProperty({ example: 6193 })
  tmdbId: number;

  @ApiProperty({ type: String, format: 'date-time', example: '2026-12-01T10:00:00.000Z' })
  followedAt: string;

  @ApiProperty({
    enum: CREDIT_GROUP_VALUES,
    isArray: true,
    nullable: true,
    type: [String],
    description: 'Roles that notify; null means all roles',
  })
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
    type: PersonEventFeedMediaDto,
    nullable: true,
    description: 'Set when the title is a ready catalog title',
  })
  media: PersonEventFeedMediaDto | null;
}

export class FollowedPersonProgressDto {
  @ApiProperty({ example: 4, description: 'Counted works the viewer has seen' })
  seen: number;

  @ApiProperty({
    example: 40,
    description:
      'Released works that count as a role: no guest TV parts under 2 episodes, no uncredited acting, no unreleased or undated titles; titles outside the catalog included',
  })
  total: number;

  @ApiProperty({ example: 12, description: 'Counted works that are in the catalog' })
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

  @ApiProperty({
    type: FollowedPersonProgressDto,
    description: 'Over all stored credits of the person, whatever the role',
  })
  progress: FollowedPersonProgressDto;

  @ApiProperty({
    enum: CREDIT_GROUP_VALUES,
    enumName: 'PersonCreditGroup',
    nullable: true,
    description:
      'Main role: the group with the most seen titles, ties and nothing seen going to the known-for department group, else the largest group; null when the person has no counted credits',
  })
  mainGroup: CreditGroup | null;

  @ApiProperty({
    type: FollowedPersonProgressDto,
    nullable: true,
    description: 'Same rules as the person progress card, for mainGroup only',
  })
  mainGroupProgress: FollowedPersonProgressDto | null;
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

  @ApiProperty({ example: 3, description: 'Counted works the viewer has seen' })
  seen: number;

  @ApiProperty({ example: 1, description: 'Counted works the viewer is watching' })
  inProgress: number;

  @ApiProperty({
    example: 20,
    description:
      'Released works that count as a role: no guest TV parts under 2 episodes, no uncredited acting, no unreleased or undated titles; titles outside the catalog included',
  })
  total: number;

  @ApiProperty({ example: 8, description: 'Counted works that are in the catalog' })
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

  @ApiProperty({
    enum: CREDIT_GROUP_VALUES,
    enumName: 'PersonCreditGroup',
    nullable: true,
    description:
      'Group shown first and used for nextToWatch: the one with the most seen titles, ties and nothing seen going to the known-for department group, else the largest group',
  })
  mainGroup: CreditGroup | null;

  @ApiProperty({
    type: NextToWatchDto,
    nullable: true,
    description:
      'Best unseen counted catalog title of mainGroup: planned first, in progress last, then known-for rank, then the known-for score of that role',
  })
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
