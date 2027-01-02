import { ApiProperty } from '@nestjs/swagger';

import { IsBoolean, IsInt, IsNotEmpty, IsString, IsUUID, MaxLength, Min } from 'class-validator';

import { ImageDto, StillEpisodeDto } from '@/common/dtos';
import {
  StillChangeKind,
  type StillChangeKindType,
} from '@/modules/fixes/domain/constants/still.constants';

import { SavedChangeDto } from './direct-fix.dto';
import { TextAuthorDto } from './fix-context.dto';

const MAX_PATH_LENGTH = 200;

export class ModeratedStillDto {
  @ApiProperty({ example: '/w2uGvCpMtvRqZg6waC1hvLyZoJa.jpg', description: 'TMDB image path' })
  path!: string;

  @ApiProperty({
    example: 3840,
    type: Number,
    nullable: true,
    description: 'null: TMDB did not say',
  })
  width!: number | null;

  @ApiProperty({ example: 2160, type: Number, nullable: true })
  height!: number | null;

  @ApiProperty({
    type: StillEpisodeDto,
    nullable: true,
    description: 'Episode the still is from. null: a movie, or an episode our list does not have',
  })
  episode!: StillEpisodeDto | null;

  @ApiProperty({ description: 'Send it as expectedHeadSeq with a change of this still' })
  headSeq!: number;

  @ApiProperty({ type: TextAuthorDto, nullable: true, description: 'Who hid it' })
  changedBy!: TextAuthorDto | null;
}

export class ModeratedStillsDto {
  @ApiProperty({ type: [ModeratedStillDto], description: 'In the order of the site' })
  shown!: ModeratedStillDto[];

  @ApiProperty({ type: [ModeratedStillDto] })
  hidden!: ModeratedStillDto[];
}

export class StillFixRequestDto {
  @ApiProperty({ format: 'uuid', description: 'One per tap, so a repeated request adds nothing' })
  @IsUUID()
  clientKey!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  mediaItemId!: string;

  @ApiProperty({ maxLength: MAX_PATH_LENGTH, example: '/w2uGvCpMtvRqZg6waC1hvLyZoJa.jpg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_PATH_LENGTH)
  path!: string;

  @ApiProperty({ description: 'true hides the still, false shows it again' })
  @IsBoolean()
  isHidden!: boolean;

  @ApiProperty({ description: 'headSeq the moderator saw. A newer change answers 409' })
  @IsInt()
  @Min(0)
  expectedHeadSeq!: number;
}

export class StillFixResponseDto {
  @ApiProperty({ type: SavedChangeDto, nullable: true, description: 'null: nothing has changed' })
  change!: SavedChangeDto | null;
}

export class RevisionStillDto {
  @ApiProperty({ type: ImageDto })
  image!: ImageDto;

  @ApiProperty({ enum: StillChangeKind, enumName: 'StillChangeKind' })
  kind!: StillChangeKindType;
}
