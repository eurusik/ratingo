import { ApiProperty } from '@nestjs/swagger';

export class AuthorProgressDto {
  @ApiProperty({ type: Number, nullable: true, example: 2 })
  season!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 8 })
  episode!: number | null;

  @ApiProperty({ example: false, description: 'Finished the show, or watched the movie' })
  finished!: boolean;
}

export class SpoilerLevelDto {
  @ApiProperty({ enum: ['episode', 'finished', 'unknown'], example: 'episode' })
  kind!: 'episode' | 'finished' | 'unknown';

  @ApiProperty({ type: Number, nullable: true, example: 2 })
  season!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 8 })
  episode!: number | null;
}
