import { ApiProperty } from '@nestjs/swagger';

/**
 * Where the author was in the title when they wrote the text.
 */
export class AuthorProgressDto {
  @ApiProperty({ type: Number, nullable: true, example: 2 })
  season!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 8 })
  episode!: number | null;

  @ApiProperty({ example: false, description: 'Finished the show, or watched the movie' })
  finished!: boolean;
}

/**
 * How far a viewer must be to see a spoiler:
 * episode = reach that episode, finished = finish the title,
 * unknown = the author's progress is unknown, blurred for everyone.
 */
export class SpoilerLevelDto {
  @ApiProperty({ enum: ['episode', 'finished', 'unknown'], example: 'episode' })
  kind!: 'episode' | 'finished' | 'unknown';

  @ApiProperty({ type: Number, nullable: true, example: 2 })
  season!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 8 })
  episode!: number | null;
}
