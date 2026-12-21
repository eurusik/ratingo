import { ApiProperty } from '@nestjs/swagger';

import { IsIn } from 'class-validator';

import {
  VOTE_TYPE,
  VOTE_TYPE_VALUES,
  type VoteType,
} from '@/modules/reviews/domain/constants/review.constants';

export class ReviewVoteDto {
  @ApiProperty({
    enum: VOTE_TYPE_VALUES,
    example: VOTE_TYPE.LIKE,
    deprecated: true,
    description: 'Legacy vote: like adds a heart reaction, dislike changes nothing',
  })
  @IsIn(VOTE_TYPE_VALUES)
  voteType: VoteType;
}

export class VoteResultDto {
  @ApiProperty({
    enum: ['added', 'removed', 'unchanged'],
    example: 'added',
    deprecated: true,
    description: 'What happened to the vote',
  })
  action: 'added' | 'removed' | 'unchanged';

  @ApiProperty({
    type: String,
    enum: [VOTE_TYPE.LIKE],
    example: VOTE_TYPE.LIKE,
    nullable: true,
    deprecated: true,
    description: "'like' when the viewer has a heart reaction",
  })
  currentVote: VoteType | null;
}
