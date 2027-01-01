import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { ImageDto } from '@/common/dtos';
import { TrimString } from '@/common/dtos/trim-string.transform';
import { MediaType } from '@/common/enums/media-type.enum';
import {
  FixReason,
  type FixFieldType,
  type FixReasonType,
} from '@/modules/fixes/domain/constants/fix.constants';
import {
  RevisionOrigin,
  type RevisionOriginType,
} from '@/modules/fixes/domain/constants/override.constants';

import { FIX_FIELD_VALUES } from './fix-context.dto';
import { RevisionStillDto } from './still.dto';
import { LoggedTrailerDto, RevisionTrailerDto } from './trailer.dto';

export const RevisionFilter = { ALL: 'all', REVERTED: 'reverted' } as const;
export type RevisionFilterType = (typeof RevisionFilter)[keyof typeof RevisionFilter];

export const DEFAULT_REVISIONS_LIMIT = 30;

const MAX_REVISIONS_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const MAX_REASON_NOTE_LENGTH = 500;
const FILTER_VALUES = Object.values(RevisionFilter);
const REASON_VALUES = Object.values(FixReason);

export class RevisionListQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only changes of this title and its episodes',
  })
  @IsOptional()
  @IsUUID()
  mediaItemId?: string;

  @ApiPropertyOptional({ enum: FILTER_VALUES, default: RevisionFilter.ALL })
  @IsOptional()
  @IsIn(FILTER_VALUES)
  filter?: RevisionFilterType;

  @ApiPropertyOptional({
    maxLength: MAX_SEARCH_LENGTH,
    description: 'Part of a title or of the name of the person who made the change',
  })
  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(MAX_SEARCH_LENGTH)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'nextCursor of the previous page' })
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @ApiPropertyOptional({ default: DEFAULT_REVISIONS_LIMIT, maximum: MAX_REVISIONS_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_REVISIONS_LIMIT)
  limit?: number;
}

export class RevisionReasonDto {
  @ApiPropertyOptional({ enum: REASON_VALUES, enumName: 'FixReason', nullable: true })
  @IsOptional()
  @IsIn(REASON_VALUES)
  code?: FixReasonType | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MAX_REASON_NOTE_LENGTH,
    description: 'Required for the reason «other»',
  })
  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(MAX_REASON_NOTE_LENGTH)
  note?: string | null;
}

export class RevertRequestDto {
  @ApiProperty({ description: 'headSeq the moderator saw. A newer change answers 409' })
  @IsInt()
  @Min(1)
  expectedHeadSeq!: number;

  @ApiPropertyOptional({
    type: RevisionReasonDto,
    description: 'Required when the change belongs to someone else (needsReason)',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RevisionReasonDto)
  reason?: RevisionReasonDto;
}

export class RevisionTitleDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: MediaType, enumName: 'MediaType' })
  type!: MediaType;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: ImageDto, nullable: true })
  poster!: ImageDto | null;
}

export class RevisionActorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  username!: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl!: string | null;

  @ApiProperty({ description: 'False when the profile is private and has no card' })
  isProfilePublic!: boolean;
}

export class RevisionPictureDto {
  @ApiProperty({ type: ImageDto })
  image!: ImageDto;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'uk',
    description: 'ISO 639-1, zxx for a picture without words, null when it is not known',
  })
  language!: string | null;
}

export class RevisionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    enum: RevisionOrigin,
    enumName: 'RevisionOrigin',
    description:
      'direct: a person wrote the text; revert: a person returned an older one; relocate, detach, reattach: the site moved, hid or showed it again after the source renumbered episodes',
  })
  origin!: RevisionOriginType;

  @ApiProperty({ type: RevisionTitleDto })
  title!: RevisionTitleDto;

  @ApiProperty({ type: Number, nullable: true, description: 'As it was at that moment' })
  seasonNumber!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  episodeNumber!: number | null;

  @ApiProperty({ enum: FIX_FIELD_VALUES, enumName: 'FixField' })
  field!: FixFieldType;

  @ApiProperty({ type: String, nullable: true })
  textBefore!: string | null;

  @ApiProperty({ type: RevisionPictureDto, nullable: true, description: 'Only for a picture' })
  pictureBefore!: RevisionPictureDto | null;

  @ApiProperty({ description: 'false: the text before came from the source' })
  isBeforeOurs!: boolean;

  @ApiProperty({ type: String, nullable: true })
  textAfter!: string | null;

  @ApiProperty({ type: RevisionPictureDto, nullable: true, description: 'Only for a picture' })
  pictureAfter!: RevisionPictureDto | null;

  @ApiProperty({ description: 'false: the text of the source was returned' })
  isAfterOurs!: boolean;

  @ApiProperty({
    type: RevisionTrailerDto,
    nullable: true,
    description: 'Only for a trailer; both texts are null then',
  })
  trailer!: RevisionTrailerDto | null;

  @ApiProperty({
    type: RevisionStillDto,
    nullable: true,
    description: 'Only for a still that was hidden or returned',
  })
  still!: RevisionStillDto | null;

  @ApiProperty({
    type: RevisionActorDto,
    nullable: true,
    description: 'null when the site did it itself or the account is gone',
  })
  actor!: RevisionActorDto | null;

  @ApiProperty({ type: RevisionReasonDto, nullable: true })
  reason!: RevisionReasonDto | null;

  @ApiProperty({ description: 'A later change returned the text from before this one' })
  isReverted!: boolean;

  @ApiProperty()
  createdAt!: Date;
}

export class RevisionListDto {
  @ApiProperty({ type: [RevisionDto] })
  data!: RevisionDto[];

  @ApiProperty({ type: String, nullable: true, description: 'Pass as cursor for the next page' })
  nextCursor!: string | null;
}

export class RevisionDetailsDto extends RevisionDto {
  @ApiProperty({ description: 'Number of the latest change; send it as expectedHeadSeq' })
  headSeq!: number;

  @ApiProperty({
    type: [RevisionDto],
    description: 'Newer texts that a revert removes together with this one, oldest first',
  })
  laterChanges!: RevisionDto[];

  @ApiProperty()
  canRevert!: boolean;

  @ApiProperty({ description: 'A revert touches a text of another person, so it needs a reason' })
  needsReason!: boolean;

  @ApiProperty({
    enum: REASON_VALUES,
    enumName: 'FixReason',
    isArray: true,
    description: 'Reasons that fit this field, in the order to offer them',
  })
  allowedReasons!: readonly FixReasonType[];

  @ApiProperty({
    type: RevisionPictureDto,
    nullable: true,
    description: 'The picture that a revert returns. null for a text or when the source has none',
  })
  restoredPicture!: RevisionPictureDto | null;

  @ApiProperty({
    type: LoggedTrailerDto,
    nullable: true,
    description:
      'The trailer that a revert returns. null for another field or when the title had no such trailer',
  })
  restoredTrailer!: LoggedTrailerDto | null;
}
