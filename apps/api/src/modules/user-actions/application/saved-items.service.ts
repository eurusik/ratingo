import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';

import { type UserSavedItem, type SavedItemList, SAVED_ITEM_LIST } from '../domain/entities';
import { USER_MEDIA_ACTION } from '../domain/entities/user-media-action.entity';
import { ItemRemovedFromForLaterEvent } from '../domain/events/item-removed-from-for-later.event';
import { ItemSavedForLaterEvent } from '../domain/events/item-saved-for-later.event';
import {
  type IUserMediaActionRepository,
  USER_MEDIA_ACTION_REPOSITORY,
} from '../domain/repositories/user-media-action.repository.interface';
import {
  type IUserSavedItemRepository,
  USER_SAVED_ITEM_REPOSITORY,
  type SavedItemListFilters,
  type SavedItemWithMedia,
} from '../domain/repositories/user-saved-item.repository.interface';

/**
 * Payload for saving an item.
 */
export interface SaveItemPayload {
  userId: string;
  mediaItemId: string;
  list: SavedItemList;
  context?: string;
  reasonKey?: string;
}

/**
 * Application service for saved items use cases.
 */
@Injectable()
export class SavedItemsService {
  private readonly logger = new Logger(SavedItemsService.name);

  constructor(
    @Inject(USER_SAVED_ITEM_REPOSITORY)
    private readonly savedItemRepo: IUserSavedItemRepository,
    @Inject(USER_MEDIA_ACTION_REPOSITORY)
    private readonly actionRepo: IUserMediaActionRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Saves an item to a list and logs the action.
   * Automatically removes from the other list (mutual exclusivity).
   *
   * @param {SaveItemPayload} payload - Save payload
   * @returns {Promise<UserSavedItem>} Saved item
   */
  async saveItem(payload: SaveItemPayload): Promise<UserSavedItem> {
    const { userId, mediaItemId, list, context, reasonKey } = payload;

    // Mutual exclusivity: remove from the other list if present
    const otherList =
      list === SAVED_ITEM_LIST.FOR_LATER ? SAVED_ITEM_LIST.CONSIDERING : SAVED_ITEM_LIST.FOR_LATER;

    const wasInOtherList = await this.savedItemRepo.remove(userId, mediaItemId, otherList);
    if (wasInOtherList) {
      this.logger.log(
        `User ${userId} auto-removed ${mediaItemId} from ${otherList} (moved to ${list})`,
      );
      await this.announceIfLeftForLater(userId, mediaItemId, otherList);
    }

    const item = await this.savedItemRepo.upsert({ userId, mediaItemId, list, reasonKey });

    const action =
      list === SAVED_ITEM_LIST.FOR_LATER
        ? USER_MEDIA_ACTION.SAVE_FOR_LATER
        : USER_MEDIA_ACTION.CONSIDER;

    await this.actionRepo.create({
      userId,
      mediaItemId,
      action,
      context: context ?? null,
      reasonKey: reasonKey ?? null,
    });

    this.logger.log(`User ${userId} saved ${mediaItemId} to ${list}`);
    if (list === SAVED_ITEM_LIST.FOR_LATER) {
      await this.eventEmitter.emitAsync(
        ItemSavedForLaterEvent.eventName,
        new ItemSavedForLaterEvent(userId, mediaItemId),
      );
    }
    return item;
  }

  /**
   * Removes an item from a list and logs the action.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @param {SavedItemList} list - List type
   * @param {string} context - Action context
   * @returns {Promise<boolean>} True if removed
   */
  async unsaveItem(
    userId: string,
    mediaItemId: string,
    list: SavedItemList,
    context?: string,
  ): Promise<boolean> {
    const removed = await this.savedItemRepo.remove(userId, mediaItemId, list);

    if (removed) {
      await this.actionRepo.create({
        userId,
        mediaItemId,
        action: USER_MEDIA_ACTION.UNSAVE,
        context: context ?? null,
        payload: { list },
      });
      this.logger.log(`User ${userId} unsaved ${mediaItemId} from ${list}`);
      await this.announceIfLeftForLater(userId, mediaItemId, list);
    }

    return removed;
  }

  private async announceIfLeftForLater(
    userId: string,
    mediaItemId: string,
    list: SavedItemList,
  ): Promise<void> {
    if (list !== SAVED_ITEM_LIST.FOR_LATER) return;
    await this.eventEmitter.emitAsync(
      ItemRemovedFromForLaterEvent.eventName,
      new ItemRemovedFromForLaterEvent(userId, mediaItemId),
    );
  }

  /**
   * Gets lists where item is saved.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<SavedItemList[]>} Lists
   */
  async getListsForMedia(userId: string, mediaItemId: string): Promise<SavedItemList[]> {
    return this.savedItemRepo.findListsForMedia(userId, mediaItemId);
  }

  /**
   * Lists saved items with media.
   *
   * @param {string} userId - User identifier
   * @param {SavedItemList} list - List type
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @param {SavedItemListFilters} filters - Media type and title search
   * @returns {Promise<{ total: number; data: SavedItemWithMedia[] }>} Paginated result
   */
  async listWithMedia(
    userId: string,
    list: SavedItemList,
    limit = DEFAULT_PAGE_SIZE,
    offset = 0,
    filters: SavedItemListFilters = {},
  ): Promise<{ total: number; data: SavedItemWithMedia[] }> {
    const [total, data] = await Promise.all([
      this.savedItemRepo.count(userId, list, filters),
      this.savedItemRepo.listWithMedia(userId, list, limit, offset, filters),
    ]);
    return { total, data };
  }

  /**
   * Counts saved items in a given list for the user.
   *
   * @param {string} userId - User identifier
   * @param {SavedItemList} list - List type
   * @returns {Promise<number>} Count of saved items
   */
  async countByList(userId: string, list: SavedItemList): Promise<number> {
    return this.savedItemRepo.count(userId, list);
  }

  /**
   * Gets save status for multiple media items in batch.
   *
   * @param {string} userId - User identifier
   * @param {string[]} mediaItemIds - Media item identifiers
   * @returns {Promise<Record<string, { isForLater: boolean; isConsidering: boolean }>>} Status map
   */
  async getBatchStatus(
    userId: string,
    mediaItemIds: string[],
  ): Promise<Record<string, { isForLater: boolean; isConsidering: boolean }>> {
    const listsMap = await this.savedItemRepo.findListsForMediaBatch(userId, mediaItemIds);

    const result: Record<string, { isForLater: boolean; isConsidering: boolean }> = {};
    for (const mediaItemId of mediaItemIds) {
      const lists = listsMap.get(mediaItemId) ?? [];
      result[mediaItemId] = {
        isForLater: lists.includes(SAVED_ITEM_LIST.FOR_LATER),
        isConsidering: lists.includes(SAVED_ITEM_LIST.CONSIDERING),
      };
    }
    return result;
  }
}
