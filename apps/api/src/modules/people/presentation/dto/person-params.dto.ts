import { ApiProperty } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

const MAX_TMDB_ID = 2_147_483_647;

export class PersonParamsDto {
  @ApiProperty({ example: 287, minimum: 1, maximum: MAX_TMDB_ID, description: 'TMDB person id' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TMDB_ID)
  tmdbId: number;
}
