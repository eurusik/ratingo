import type { UserCard, UserCardProgress } from '@/modules/users/domain/read-models/user-card';

import type { UserCardDto, UserCardProgressDto } from '../dto/user-card.dto';

function toProgressDto(progress: UserCardProgress): UserCardProgressDto {
  if (progress.kind === 'movie') {
    return { kind: 'movie', season: null, episode: null, finished: progress.watched };
  }
  return {
    kind: 'show',
    season: progress.season,
    episode: progress.episode,
    finished: progress.finished,
  };
}

export function toUserCardDto(card: UserCard): UserCardDto {
  return {
    id: card.id,
    username: card.username,
    avatarUrl: card.avatarUrl,
    joinedAt: card.joinedAt,
    tracked: card.tracked,
    progressHere: card.progressHere ? toProgressDto(card.progressHere) : null,
  };
}
