import { type OffsetPaginationMeta } from '@/common/dtos';
import { type PageRequest } from '@/modules/people/domain/entities/followed-person';

export interface PageSlice {
  count: number;
  hasMore: boolean;
  total?: number;
}

export function toOffsetPaginationMeta(page: PageRequest, slice: PageSlice): OffsetPaginationMeta {
  return {
    count: slice.count,
    ...(slice.total === undefined ? {} : { total: slice.total }),
    limit: page.limit,
    offset: page.offset,
    hasMore: slice.hasMore,
  };
}
