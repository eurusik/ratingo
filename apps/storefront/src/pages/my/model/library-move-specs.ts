import type { ReactNode } from 'react';
import type { LibraryList } from '@/entities/library';
import { putOnShelf, shelvedMessage, takeOffShelf, type Shelf } from '@/features/shelve-show';
import { libraryApi, type ActiveRewatch, type SaveList } from '@/shared/api';
import { interpolate, type Dictionary } from '@/shared/i18n';
import type { HistoryRow } from './history-months';
import type { LibraryTitle } from './library-title';
import type { PlanRow } from './plan-order';

export interface MoveSpec {
  title: LibraryTitle;
  viewingId?: string;
  from?: LibraryList;
  to?: LibraryList;
  message: string;
  description?: ReactNode;
  commit: () => Promise<unknown>;
  revert: () => Promise<unknown>;
}

async function saveTo(mediaItemId: string, lists: readonly SaveList[]): Promise<void> {
  for (const list of lists) await libraryApi.save(mediaItemId, list);
}

async function unsaveFrom(mediaItemId: string, lists: readonly SaveList[]): Promise<void> {
  for (const list of lists) await libraryApi.unsave(mediaItemId, list);
}

function backToPlan(row: PlanRow) {
  return async () => {
    await saveTo(row.title.mediaItemId, row.lists);
    await libraryApi.setState(row.title.mediaItemId, row.state ?? 'planned', row.title.type);
  };
}

export function moveSpecs(dict: Dictionary) {
  const toast = dict.my.toast;
  const say = (template: string, title: LibraryTitle) =>
    interpolate(template, { title: title.title });

  const toShelf = (title: LibraryTitle, shelf: Shelf): MoveSpec => ({
    title,
    from: 'watching',
    to: shelf,
    message: shelvedMessage(shelf, title, dict),
    commit: () => putOnShelf[shelf](title),
    revert: () => takeOffShelf[shelf](title),
  });

  return {
    pause: (title: LibraryTitle) => toShelf(title, 'paused'),
    drop: (title: LibraryTitle) => toShelf(title, 'dropped'),
    dropPaused: (title: LibraryTitle): MoveSpec => ({
      title,
      from: 'paused',
      to: 'dropped',
      message: shelvedMessage('dropped', title, dict),
      commit: () => putOnShelf.dropped(title),
      revert: async () => {
        await takeOffShelf.dropped(title);
        await putOnShelf.paused(title);
      },
    }),
    restore: (title: LibraryTitle, shelf: Shelf): MoveSpec => ({
      title,
      from: shelf,
      to: 'watching',
      message: say(toast.restored, title),
      commit: () => takeOffShelf[shelf](title),
      revert: () => putOnShelf[shelf](title),
    }),
    start: (row: PlanRow): MoveSpec => ({
      title: row.title,
      from: 'plan',
      to: 'watching',
      message: say(toast.started, row.title),
      commit: async () => {
        await libraryApi.startWatching(row.title.mediaItemId);
        await unsaveFrom(row.title.mediaItemId, row.lists);
      },
      revert: backToPlan(row),
    }),
    startOver: (row: PlanRow, viewingId: string): MoveSpec => ({
      title: row.title,
      from: 'plan',
      to: 'watching',
      message: say(dict.saveToLibrary.toast.startedOver, row.title),
      commit: () => libraryApi.startRewatch(row.title.mediaItemId, viewingId),
      revert: async () => {
        await libraryApi.cancelRewatch(row.title.mediaItemId, viewingId);
        await saveTo(row.title.mediaItemId, row.lists);
      },
    }),
    stopRewatch: (title: LibraryTitle, { viewingId }: ActiveRewatch): MoveSpec => ({
      title,
      viewingId,
      message: say(dict.saveToLibrary.toast.rewatchStopped, title),
      commit: () => libraryApi.stopRewatch(title.mediaItemId, viewingId),
      revert: () => libraryApi.startRewatch(title.mediaItemId, viewingId),
    }),
    watchMovieAgain: (row: PlanRow, viewingId: string, rateAction: ReactNode): MoveSpec => ({
      title: row.title,
      from: 'plan',
      message: interpolate(dict.saveToLibrary.toast.watchedAgain, { title: row.title.title }),
      description: rateAction,
      commit: () => libraryApi.addViewing(row.title.mediaItemId, viewingId),
      revert: async () => {
        await libraryApi.removeViewing(row.title.mediaItemId, viewingId);
        await saveTo(row.title.mediaItemId, row.lists);
      },
    }),
    removeViewing: ({ title, viewingId, watchedAt, isDateKnown }: HistoryRow): MoveSpec => ({
      title,
      viewingId,
      message: say(toast.viewingRemoved, title),
      commit: () => libraryApi.removeViewing(title.mediaItemId, viewingId),
      revert: () =>
        libraryApi.addViewing(title.mediaItemId, viewingId, { watchedAt, dateKnown: isDateKnown }),
    }),
    markMovieWatched: (row: PlanRow, rateAction: ReactNode): MoveSpec => ({
      title: row.title,
      from: 'plan',
      to: 'history',
      message: say(toast.movieWatched, row.title),
      description: rateAction,
      commit: async () => {
        await libraryApi.setState(row.title.mediaItemId, 'completed', row.title.type);
        await unsaveFrom(row.title.mediaItemId, row.lists);
      },
      revert: backToPlan(row),
    }),
    removeFromPlan: (row: PlanRow): MoveSpec => ({
      title: row.title,
      from: 'plan',
      message: say(toast.removed, row.title),
      commit: () => unsaveFrom(row.title.mediaItemId, row.lists),
      revert: () => saveTo(row.title.mediaItemId, row.lists),
    }),
    rate: (title: LibraryTitle, rating: number | null, previous: number | null): MoveSpec => ({
      title,
      message: say(toast.rated, title),
      commit: () => libraryApi.setRating(title.mediaItemId, rating, title.type),
      revert: () => libraryApi.setRating(title.mediaItemId, previous, title.type),
    }),
  };
}

export type MoveSpecs = ReturnType<typeof moveSpecs>;
