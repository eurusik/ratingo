import type { GetData, components, operations } from '@ratingo/api-contract';
import {
  apiDelete,
  apiGet,
  apiGetOrNull,
  apiPatch,
  apiPatchOrNull,
  apiPost,
  apiPut,
} from '@ratingo/web-core/api';
import type { MediaType } from './catalog';

export type MediaSaveStatus = components['schemas']['MediaSaveStatusDto'];
export type SaveList = components['schemas']['SaveItemDto']['list'];
type SaveResult = components['schemas']['SaveActionResultDto'];
type UnsaveResult = components['schemas']['UnsaveActionResultDto'];
type BatchRatings = GetData<'/api/user-media/batch-ratings'>;
type SetUserMediaState = components['schemas']['SetUserMediaStateDto'];
export type UserMediaState = components['schemas']['MeUserMediaListItemDto'];
export type WatchState = UserMediaState['state'];
export type LibraryPage = components['schemas']['PaginatedMeUserMediaResponseDto'];
export type LibraryCounts = components['schemas']['MeListCountsResponseDto'];
export type SavedItem = components['schemas']['SavedItemWithMediaResponseDto'];
export type SavedPage = components['schemas']['PaginatedSavedItemsResponseDto'];
export type UpNextList = components['schemas']['UpNextResponseDto'];
export type UpNextItem = components['schemas']['UpNextItemDto'];
type LibrarySort = NonNullable<
  NonNullable<operations['MeListsController_history']['parameters']['query']>['sort']
>;

export interface LibraryPageQuery {
  limit: number;
  offset: number;
  type?: MediaType;
  sort?: LibrarySort;
  q?: string;
}

type HistoryState = NonNullable<
  NonNullable<operations['MeListsController_history']['parameters']['query']>['state']
>;

export type ActiveRewatch = components['schemas']['ActiveRewatchDto'];

export interface ViewerMark {
  rating: number | null;
  state: WatchState | null;
  rewatch: ActiveRewatch | null;
}

export type Viewing = components['schemas']['ViewingDto'];
export type PastViewing = Required<components['schemas']['AddViewingDto']>;
type TitleViewings = components['schemas']['TitleViewingsDto'];
type ChangeViewingDate = components['schemas']['ChangeViewingDateDto'];
export type ViewingHistoryItem = components['schemas']['ViewingHistoryItemDto'];
export type WatchStats = components['schemas']['WatchStatsDto'];
export type WatchStatsQuery = NonNullable<
  operations['WatchStatsController_stats']['parameters']['query']
>;
type ViewingHistoryPage = components['schemas']['PaginatedViewingHistoryDto'];

interface BatchSaveStatuses {
  statuses: Record<string, MediaSaveStatus>;
}

const SAVE_TIMEOUT_MS = 30_000;

const viewingsPath = (mediaItemId: string) => `user-media/${mediaItemId}/viewings`;

const rewatchPath = (mediaItemId: string, viewingId: string) =>
  `user-media/${mediaItemId}/rewatches/${viewingId}`;

export const libraryApi = {
  getUpNext(limit: number): Promise<UpNextList> {
    return apiGet<UpNextList>('me/up-next', { searchParams: { limit } });
  },

  async getSaveStatuses(
    mediaItemIds: readonly string[],
    { timeout }: { timeout?: number } = {},
  ): Promise<Record<string, MediaSaveStatus>> {
    const batch = await apiGet<BatchSaveStatuses>('me/saved-items/status/batch', {
      searchParams: { ids: mediaItemIds.join(',') },
      ...(timeout === undefined ? {} : { timeout }),
    });
    return batch.statuses;
  },

  async save(mediaItemId: string, list: SaveList): Promise<MediaSaveStatus> {
    const result = await apiPost<SaveResult>(
      `me/saved-items/${mediaItemId}`,
      { list, context: 'card' },
      { timeout: SAVE_TIMEOUT_MS },
    );
    return result.status;
  },

  async unsave(mediaItemId: string, list: SaveList): Promise<MediaSaveStatus> {
    const result = await apiDelete<UnsaveResult>(`me/saved-items/${mediaItemId}`, {
      json: { list, context: 'card' },
      timeout: SAVE_TIMEOUT_MS,
    });
    return result.status;
  },

  async getViewerMarks(mediaItemIds: readonly string[]): Promise<Record<string, ViewerMark>> {
    const batch = await apiGet<BatchRatings>('user-media/batch-ratings', {
      searchParams: { ids: mediaItemIds.join(',') },
    });
    return Object.fromEntries(
      mediaItemIds.map((id) => [
        id,
        {
          rating: batch.ratings[id] ?? null,
          state: batch.states?.[id] ?? null,
          rewatch: batch.rewatches?.[id] ?? null,
        },
      ]),
    );
  },

  getMediaState(mediaItemId: string): Promise<UserMediaState | null> {
    return apiGetOrNull<UserMediaState>(`user-media/${mediaItemId}`);
  },

  startWatching(mediaItemId: string): Promise<UserMediaState> {
    return apiPatch<UserMediaState>(`user-media/${mediaItemId}`, {
      state: 'watching',
    } satisfies SetUserMediaState);
  },

  getCounts(): Promise<LibraryCounts> {
    return apiGet<LibraryCounts>('me/lists/counts');
  },

  getHistory(query: LibraryPageQuery & { state?: HistoryState }): Promise<LibraryPage> {
    return apiGet<LibraryPage>('me/history', { searchParams: { ...query } });
  },

  getViewingHistory(query: Omit<LibraryPageQuery, 'sort'>): Promise<ViewingHistoryPage> {
    return apiGet<ViewingHistoryPage>('me/viewings', { searchParams: { ...query } });
  },

  getWatchStats(query: WatchStatsQuery): Promise<WatchStats> {
    return apiGet<WatchStats>('me/watch-stats', { searchParams: { ...query } });
  },

  async getViewings(mediaItemId: string): Promise<Viewing[]> {
    return (await apiGet<TitleViewings>(viewingsPath(mediaItemId))).viewings;
  },

  async addViewing(mediaItemId: string, viewingId: string, past?: PastViewing): Promise<Viewing[]> {
    const path = `${viewingsPath(mediaItemId)}/${viewingId}`;
    return (await apiPut<TitleViewings>(path, past ?? {})).viewings;
  },

  async changeViewingDate(
    mediaItemId: string,
    viewingId: string,
    watchedAt: string,
  ): Promise<Viewing[]> {
    const path = `${viewingsPath(mediaItemId)}/${viewingId}`;
    const body = { watchedAt } satisfies ChangeViewingDate;
    return (await apiPatch<TitleViewings>(path, body)).viewings;
  },

  async removeViewing(mediaItemId: string, viewingId: string): Promise<Viewing[]> {
    const path = `${viewingsPath(mediaItemId)}/${viewingId}`;
    return (await apiDelete<TitleViewings>(path)).viewings;
  },

  startRewatch(mediaItemId: string, viewingId: string): Promise<void> {
    return apiPut<void>(rewatchPath(mediaItemId, viewingId));
  },

  stopRewatch(mediaItemId: string, viewingId: string): Promise<void> {
    return apiPost<void>(`${rewatchPath(mediaItemId, viewingId)}/stop`);
  },

  cancelRewatch(mediaItemId: string, viewingId: string): Promise<void> {
    return apiDelete(rewatchPath(mediaItemId, viewingId));
  },

  getCaughtUp(query: LibraryPageQuery): Promise<LibraryPage> {
    return apiGet<LibraryPage>('me/caught-up', { searchParams: { ...query } });
  },

  getPaused(query: LibraryPageQuery): Promise<LibraryPage> {
    return apiGet<LibraryPage>('me/paused', { searchParams: { ...query } });
  },

  getDropped(query: LibraryPageQuery): Promise<LibraryPage> {
    return apiGet<LibraryPage>('me/dropped', { searchParams: { ...query } });
  },

  getSaved(list: SaveList, query: LibraryPageQuery): Promise<SavedPage> {
    const path = list === 'for_later' ? 'me/saved-items/for-later' : 'me/saved-items/considering';
    return apiGet<SavedPage>(path, { searchParams: { ...query } });
  },

  setState(mediaItemId: string, state: WatchState, mediaType: MediaType): Promise<UserMediaState> {
    return apiPatch<UserMediaState>(`user-media/${mediaItemId}`, {
      state,
      mediaType,
    } satisfies SetUserMediaState);
  },

  pause(mediaItemId: string): Promise<UserMediaState> {
    return apiPost<UserMediaState>(`user-media/${mediaItemId}/pause`);
  },

  resume(mediaItemId: string): Promise<UserMediaState> {
    return apiPost<UserMediaState>(`user-media/${mediaItemId}/resume`);
  },

  setRating(
    mediaItemId: string,
    rating: number | null,
    mediaType: MediaType,
  ): Promise<UserMediaState | null> {
    return apiPatchOrNull<UserMediaState>(`user-media/${mediaItemId}`, {
      rating,
      mediaType,
    } satisfies SetUserMediaState);
  },

  removeFromLibrary(mediaItemId: string): Promise<void> {
    return apiDelete(`user-media/${mediaItemId}`, { keepalive: true });
  },
} as const;
