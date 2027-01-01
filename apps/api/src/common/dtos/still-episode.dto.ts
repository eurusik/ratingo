import { ApiProperty } from '@nestjs/swagger';

export class StillEpisodeDto {
  @ApiProperty({ example: 2 })
  seasonNumber: number;

  @ApiProperty({ example: 5 })
  number: number;
}
