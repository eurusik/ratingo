import { ApiProperty } from '@nestjs/swagger';

export class ThreadMuteResponseDto {
  @ApiProperty({ example: true })
  threadMuted!: boolean;
}
