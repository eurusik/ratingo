import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

import {
  MAX_TRAILER_NAME_LENGTH,
  TrailerAction,
  TrailerChangeKind,
  TrailerStatus,
  type TrailerActionType,
  type TrailerChangeKindType,
  type TrailerStatusType,
} from '@/modules/fixes/domain/constants/trailer.constants';
import { YOUTUBE_KEY } from '@/modules/fixes/domain/policies/youtube-link.policy';

import { SavedChangeDto } from './direct-fix.dto';
import { TextAuthorDto } from './fix-context.dto';

const MAX_LINK_LENGTH = 300;
const MAX_SENT_NAME_LENGTH = 1_000;
const MAX_LANGUAGE_LENGTH = 10;
const ACTION_VALUES = Object.values(TrailerAction);
const LANGUAGE_DESCRIPTION =
  'ISO 639-1, zxx for a video without words, und for a language not in the list';

export class LoggedTrailerDto {
  @ApiProperty()
  name!: string;

  @ApiProperty({ example: 'uk', description: LANGUAGE_DESCRIPTION })
  language!: string;

  @ApiProperty()
  isHidden!: boolean;
}

export class RevisionTrailerDto {
  @ApiProperty({ example: 'dQw4w9WgXcQ', description: 'Id of the video on YouTube' })
  key!: string;

  @ApiProperty({
    enum: TrailerChangeKind,
    enumName: 'TrailerChangeKind',
    description: 'returned: the trailer is again what the source has, or gone if it has none',
  })
  kind!: TrailerChangeKindType;

  @ApiProperty({ type: LoggedTrailerDto, nullable: true })
  before!: LoggedTrailerDto | null;

  @ApiProperty({ type: LoggedTrailerDto, nullable: true })
  after!: LoggedTrailerDto | null;
}

export class ModeratedTrailerDto {
  @ApiProperty({ example: 'dQw4w9WgXcQ', description: 'Id of the video on YouTube' })
  key!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ example: 'uk', description: LANGUAGE_DESCRIPTION })
  language!: string;

  @ApiProperty({ description: 'A moderator added it; the source did not have it then' })
  isAdded!: boolean;

  @ApiProperty({ description: 'Our name or language differs from the one of the source' })
  isEdited!: boolean;

  @ApiProperty({ description: 'Send it as expectedHeadSeq with a change of this trailer' })
  headSeq!: number;

  @ApiProperty({ type: TextAuthorDto, nullable: true, description: 'Who changed it last' })
  changedBy!: TextAuthorDto | null;
}

export class TitleTrailersDto {
  @ApiProperty({ type: [ModeratedTrailerDto], description: 'In the order of the site' })
  shown!: ModeratedTrailerDto[];

  @ApiProperty({ type: [ModeratedTrailerDto] })
  hidden!: ModeratedTrailerDto[];

  @ApiProperty({ description: 'How many trailers the site can show' })
  limit!: number;

  @ApiProperty({ type: String, nullable: true, example: 'en' })
  originalLanguage!: string | null;

  @ApiProperty({ type: [String], description: 'Languages that this server does not accept' })
  blockedLanguages!: string[];
}

export class TrailerLookupRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  mediaItemId!: string;

  @ApiProperty({ maxLength: MAX_LINK_LENGTH, example: 'https://youtu.be/dQw4w9WgXcQ' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_LINK_LENGTH)
  url!: string;
}

export class TrailerLookupDto {
  @ApiProperty({ description: 'Id of the video on YouTube; send it with the fix' })
  key!: string;

  @ApiProperty({ description: 'Name on YouTube, or ours when the title already has the video' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, description: 'null when it could not be guessed' })
  language!: string | null;

  @ApiProperty({
    enum: TrailerStatus,
    enumName: 'TrailerStatus',
    description: 'new: can be added. shown, hidden: the title already has this video',
  })
  status!: TrailerStatusType;

  @ApiProperty({ description: 'Send it as expectedHeadSeq with the fix' })
  headSeq!: number;
}

export class TrailerFixRequestDto {
  @ApiProperty({ format: 'uuid', description: 'One per form, so a repeated request adds nothing' })
  @IsUUID()
  clientKey!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  mediaItemId!: string;

  @ApiProperty({ example: 'dQw4w9WgXcQ' })
  @IsString()
  @Matches(YOUTUBE_KEY)
  key!: string;

  @ApiProperty({ description: 'headSeq the moderator saw. A newer change answers 409' })
  @IsInt()
  @Min(0)
  expectedHeadSeq!: number;

  @ApiProperty({ enum: ACTION_VALUES, enumName: 'TrailerAction' })
  @IsIn(ACTION_VALUES)
  action!: TrailerActionType;

  @ApiPropertyOptional({
    maxLength: MAX_SENT_NAME_LENGTH,
    description: `For add and edit, at most ${MAX_TRAILER_NAME_LENGTH} characters after trimming`,
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_SENT_NAME_LENGTH)
  name?: string;

  @ApiPropertyOptional({ example: 'uk', description: `For add and edit. ${LANGUAGE_DESCRIPTION}` })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_LANGUAGE_LENGTH)
  language?: string;
}

export class TrailerFixResponseDto {
  @ApiProperty({ type: SavedChangeDto, nullable: true, description: 'null: nothing has changed' })
  change!: SavedChangeDto | null;

  @ApiProperty({ type: TitleTrailersDto })
  trailers!: TitleTrailersDto;
}
