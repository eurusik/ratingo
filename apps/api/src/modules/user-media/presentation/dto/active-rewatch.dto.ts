import { ApiProperty } from '@nestjs/swagger';

import { type ActiveRewatch } from '@/modules/user-media/domain/entities/rewatch.entity';

export class ActiveRewatchDto implements ActiveRewatch {
  @ApiProperty({ type: String, format: 'uuid' })
  viewingId!: string;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    example: 2,
    description: 'Which viewing of the show it is: 2 for the first rewatch',
  })
  number!: number;
}
