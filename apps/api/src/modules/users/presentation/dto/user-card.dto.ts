import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { IsOptional, IsUUID } from 'class-validator';

export class UserCardQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Title to report the person progress on',
  })
  @IsOptional()
  @IsUUID()
  mediaItemId?: string;
}

export class UserCardTrackedDto {
  @ApiProperty({ type: Number, example: 12 })
  shows: number;

  @ApiProperty({ type: Number, example: 30 })
  movies: number;
}

export class UserCardProgressDto {
  @ApiProperty({ enum: ['show', 'movie'], example: 'show' })
  kind: 'show' | 'movie';

  @ApiProperty({ type: Number, nullable: true, example: 2, description: 'Shows only' })
  season: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 8, description: 'Shows only' })
  episode: number | null;

  @ApiProperty({
    example: false,
    description: 'Show finished (completed or caught up), or movie watched',
  })
  finished: boolean;
}

export class UserCardDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'marta' })
  username: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ example: '2026-03-01T00:00:00.000Z' })
  joinedAt: Date;

  @ApiProperty({
    type: UserCardTrackedDto,
    nullable: true,
    description: 'Null when the person hides their watch history',
  })
  tracked: UserCardTrackedDto | null;

  @ApiProperty({
    type: UserCardProgressDto,
    nullable: true,
    description: 'Null without mediaItemId, when untracked, or when watch history is hidden',
  })
  progressHere: UserCardProgressDto | null;
}
