import {
  type CreateUserData,
  IUsersRepository,
} from '../../src/modules/users/domain/repositories/users.repository.interface';
import { User } from '../../src/modules/users/domain/entities/user.entity';
import { IRefreshTokensRepository } from '../../src/modules/auth/domain/repositories/refresh-tokens.repository.interface';
import { RefreshToken } from '../../src/modules/auth/domain/entities/refresh-token.entity';
import { IUserMediaStateRepository } from '../../src/modules/user-media/domain/repositories/user-media-state.repository.interface';

export type UserData = Omit<User, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

export class InMemoryUsersRepository implements IUsersRepository {
  private users: User[] = [];

  async findById(id: string): Promise<User | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.users.find((u) => u.username === username) ?? null;
  }

  async create(data: CreateUserData & Partial<UserData>): Promise<User> {
    const user: User = {
      ...data,
      id: `user-${this.users.length + 1}`,
      createdAt: new Date(),
      updatedAt: new Date(),
      passwordHash: data.passwordHash,
      avatarUrl: data.avatarUrl ?? null,
      bio: data.bio ?? null,
      location: data.location ?? null,
      website: data.website ?? null,
      preferredLanguage: data.preferredLanguage ?? null,
      preferredRegion: data.preferredRegion ?? null,
      isProfilePublic: data.isProfilePublic ?? true,
      showWatchHistory: data.showWatchHistory ?? true,
      showRatings: data.showRatings ?? true,
      allowFollowers: data.allowFollowers ?? true,
      autoSubscribeOnWatch: data.autoSubscribeOnWatch ?? true,
      notifyDiscussions: data.notifyDiscussions ?? true,
      notifyReactions: data.notifyReactions ?? true,
      role: (data.role as User['role']) ?? 'user',
    } as User;
    this.users.push(user);
    return user;
  }

  async updateProfile(id: string, payload: Partial<UserData>): Promise<User> {
    const user = this.users.find((u) => u.id === id);
    if (!user) throw new Error('User not found');
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined) {
        (user as any)[key] = value;
      }
    });
    user.updatedAt = new Date();
    return user;
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    const user = this.users.find((u) => u.id === id);
    if (user) {
      user.passwordHash = passwordHash;
    }
  }

  clear(): void {
    this.users = [];
  }
}

export class InMemoryUserMediaRepository implements IUserMediaStateRepository {
  private states: any[] = [];
  private readonly showIds = new Set<string>();

  addState(state: any) {
    this.states.push(state);
  }

  registerShow(mediaItemId: string) {
    this.showIds.add(mediaItemId);
  }

  clear() {
    this.states = [];
    this.showIds.clear();
  }

  private makeSummary(mediaItemId: string) {
    const type = this.showIds.has(mediaItemId) ? 'show' : 'movie';
    return {
      id: mediaItemId,
      type,
      title: `Title ${mediaItemId}`,
      slug: `slug-${mediaItemId}`,
      poster: null,
      releaseDate: new Date('2020-01-01'),
    };
  }

  async upsert(data: any): Promise<any> {
    const existing = this.states.find(
      (s) => s.userId === data.userId && s.mediaItemId === data.mediaItemId,
    );
    if (existing) {
      Object.assign(existing, {
        state: data.state,
        rating: data.rating ?? null,
        progress: data.progress ?? null,
        notes: data.notes ?? null,
        updatedAt: data.updatedAt ?? new Date(),
      });
      if (data.releaseDate !== undefined) {
        existing.mediaSummary = {
          ...existing.mediaSummary,
          releaseDate: data.releaseDate,
        };
      }
      return existing;
    }
    const now = new Date();
    const created = {
      id: `state-${this.states.length + 1}`,
      userId: data.userId,
      mediaItemId: data.mediaItemId,
      state: data.state,
      rating: data.rating ?? null,
      progress: data.progress ?? null,
      notes: data.notes ?? null,
      createdAt: data.createdAt ?? now,
      updatedAt: data.updatedAt ?? now,
      mediaSummary: {
        ...this.makeSummary(data.mediaItemId),
        releaseDate:
          data.releaseDate !== undefined
            ? data.releaseDate
            : this.makeSummary(data.mediaItemId).releaseDate,
      },
    };
    this.states.push(created);
    return created;
  }

  async updateStateIfIn(
    userId: string,
    mediaItemId: string,
    fromStates: ReadonlyArray<any>,
    toState: any,
  ): Promise<{ previous: any; current: any } | null> {
    const row = this.states.find((s) => s.userId === userId && s.mediaItemId === mediaItemId);
    if (!row || !fromStates.includes(row.state)) return null;
    const previous = row.state;
    row.state = toState;
    row.updatedAt = new Date();
    return { previous, current: row };
  }

  async findOne(userId: string, mediaItemId: string): Promise<any> {
    return this.states.find((s) => s.userId === userId && s.mediaItemId === mediaItemId) ?? null;
  }

  async listByUser(userId: string, limit = 20, offset = 0): Promise<any[]> {
    return this.states.filter((s) => s.userId === userId).slice(offset, offset + limit);
  }

  async findManyByMediaIds(userId: string, mediaItemIds: string[]): Promise<any[]> {
    return this.states.filter((s) => s.userId === userId && mediaItemIds.includes(s.mediaItemId));
  }

  async getStats(
    userId: string,
  ): Promise<{ moviesRated: number; showsRated: number; watchlistCount: number }> {
    const byUser = this.states.filter((s) => s.userId === userId);

    const ratedMediaItemIds = new Set(
      byUser.filter((s) => s.rating !== null && s.rating !== undefined).map((s) => s.mediaItemId),
    );

    let moviesRated = 0;
    let showsRated = 0;
    for (const id of ratedMediaItemIds) {
      const state = byUser.find((s) => s.mediaItemId === id);
      const type = state?.mediaSummary?.type;
      if (type === 'show') showsRated += 1;
      else moviesRated += 1;
    }

    const watchlistItemIds = new Set(
      byUser.filter((s) => s.state === 'planned').map((s) => s.mediaItemId),
    );

    return { moviesRated, showsRated, watchlistCount: watchlistItemIds.size };
  }

  async listWithMedia(
    userId: string,
    limit = 20,
    offset = 0,
    options?: { ratedOnly?: boolean; states?: string[]; sort?: string },
  ): Promise<any[]> {
    let items = this.states.filter((s) => s.userId === userId);

    if (options?.ratedOnly) {
      items = items.filter((s) => s.rating !== null);
    }
    const states = options?.states;
    if (states?.length) {
      items = items.filter((s) => states.includes(s.state));
    }

    switch (options?.sort) {
      case 'rating':
        items = [...items].sort(
          (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.updatedAt - a.updatedAt,
        );
        break;
      case 'releaseDate':
        items = [...items].sort(
          (a, b) =>
            (b.mediaSummary.releaseDate?.getTime() ?? 0) -
              (a.mediaSummary.releaseDate?.getTime() ?? 0) || b.updatedAt - a.updatedAt,
        );
        break;
      case 'recent':
      default:
        items = [...items].sort((a, b) => b.updatedAt - a.updatedAt);
    }

    return items.slice(offset, offset + limit);
  }

  async countWithMedia(
    userId: string,
    options?: { ratedOnly?: boolean; states?: string[]; sort?: string },
  ): Promise<number> {
    let items = this.states.filter((s) => s.userId === userId);

    if (options?.ratedOnly) {
      items = items.filter((s) => s.rating !== null);
    }

    const states = options?.states;
    if (states?.length) {
      items = items.filter((s) => states.includes(s.state));
    }

    return items.length;
  }

  async listActivityWithMedia(userId: string, limit = 20, offset = 0): Promise<any[]> {
    let items = this.states.filter((s) => s.userId === userId);
    items = items.filter((s) => s.state === 'watching' || s.progress !== null);
    items = [...items].sort((a, b) => b.updatedAt - a.updatedAt);
    return items.slice(offset, offset + limit);
  }

  async listContinueWithMedia(userId: string, limit = 20, offset = 0): Promise<any[]> {
    let items = this.states.filter((s) => s.userId === userId);
    items = items.filter((s) => s.progress !== null);
    items = [...items].sort((a, b) => b.updatedAt - a.updatedAt);
    return items.slice(offset, offset + limit);
  }

  async countActivityWithMedia(userId: string): Promise<number> {
    const items = this.states.filter(
      (s) => s.userId === userId && (s.state === 'watching' || s.progress !== null),
    );
    return items.length;
  }

  async countContinueWithMedia(userId: string): Promise<number> {
    const items = this.states.filter((s) => s.userId === userId && s.progress !== null);
    return items.length;
  }

  async findOneWithMedia(userId: string, mediaItemId: string): Promise<any> {
    return this.states.find((s) => s.userId === userId && s.mediaItemId === mediaItemId) ?? null;
  }

  async delete(userId: string, mediaItemId: string): Promise<void> {
    const index = this.states.findIndex(
      (s) => s.userId === userId && s.mediaItemId === mediaItemId,
    );
    if (index !== -1) {
      this.states.splice(index, 1);
    }
  }

  async listFavoriteUpdates(_userId: string, _options: any): Promise<any[]> {
    return [];
  }

  async findByMediaAndState(
    mediaItemId: string,
    state: string,
  ): Promise<Array<{ userId: string }>> {
    return this.states
      .filter((s) => s.mediaItemId === mediaItemId && s.state === state)
      .map((s) => ({ userId: s.userId }));
  }

  async bulkImport(
    _userId: string,
    _items: Array<{ mediaItemId: string; state: string; rating: number | null }>,
    _overwrite: boolean,
  ): Promise<{ imported: number; skipped: number; plannedMediaItemIds: string[] }> {
    return { imported: 0, skipped: 0, plannedMediaItemIds: [] };
  }

  async upsertWithGuard(data: any, guard: (existing: any) => void): Promise<any> {
    const existing = this.states.find(
      (s) => s.userId === data.userId && s.mediaItemId === data.mediaItemId,
    );
    guard(existing ?? null);
    return this.upsert(data);
  }

  async bulkReturnToWatchingOnNewEpisode(
    mediaItemId: string,
    finishedState: string,
    _asOf: Date,
  ): Promise<any[]> {
    const transitioned: any[] = [];
    for (const s of this.states) {
      if (s.mediaItemId === mediaItemId && s.state === finishedState) {
        s.state = 'watching';
        s.updatedAt = new Date();
        transitioned.push(s);
      }
    }
    return transitioned;
  }
}

export class InMemoryRefreshTokensRepository implements IRefreshTokensRepository {
  private tokens: RefreshToken[] = [];

  async issue(token: Omit<RefreshToken, 'createdAt'>): Promise<RefreshToken> {
    const issued: RefreshToken = { ...token, createdAt: new Date() } as RefreshToken;
    this.tokens.push(issued);
    return issued;
  }

  async findById(id: string): Promise<RefreshToken | null> {
    return this.tokens.find((t) => t.id === id) ?? null;
  }

  async findValidByUser(userId: string): Promise<RefreshToken[]> {
    const now = new Date();
    return this.tokens.filter((t) => t.userId === userId && !t.revokedAt && t.expiresAt >= now);
  }

  async revoke(id: string): Promise<void> {
    const token = this.tokens.find((t) => t.id === id);
    if (token) token.revokedAt = new Date();
  }

  async revokeIfActive(id: string): Promise<boolean> {
    const token = this.tokens.find((t) => t.id === id);
    if (!token || token.revokedAt) return false;
    token.revokedAt = new Date();
    return true;
  }

  async revokeAllForUser(userId: string): Promise<void> {
    this.tokens.forEach((t) => {
      if (t.userId === userId) t.revokedAt = new Date();
    });
  }
}
