import { Inject, Injectable } from '@nestjs/common';

import { MEDIA_PROGRESS_READER, type IMediaProgressReader } from '@/modules/user-media/public';

import type { UserCard } from '../domain/read-models/user-card';

import { UserProfileVisibilityPolicy, type ViewerContext } from './user-profile-visibility.policy';
import { UsersService } from './users.service';

@Injectable()
export class UserCardService {
  constructor(
    private readonly usersService: UsersService,
    @Inject(MEDIA_PROGRESS_READER)
    private readonly progressReader: IMediaProgressReader,
  ) {}

  async getCard(
    userId: string,
    viewer: ViewerContext,
    mediaItemId?: string,
  ): Promise<UserCard | null> {
    const user = await this.usersService.getById(userId);
    if (!user || !UserProfileVisibilityPolicy.canViewProfile(user, viewer)) return null;

    const base = {
      id: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
      joinedAt: user.createdAt,
    };

    if (!UserProfileVisibilityPolicy.canViewWatchHistory(user, viewer)) {
      return { ...base, tracked: null, progressHere: null };
    }

    const [tracked, progressHere] = await Promise.all([
      this.progressReader.countTracked(user.id),
      mediaItemId ? this.progressReader.getProgress(user.id, mediaItemId) : Promise.resolve(null),
    ]);

    return { ...base, tracked, progressHere };
  }
}
