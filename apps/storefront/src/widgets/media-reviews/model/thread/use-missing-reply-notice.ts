'use client';

import { useEffect, useRef } from 'react';
import { toast } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import type { useReplies } from './use-replies';
import type { Spotlight } from './use-thread';

export function useMissingReplyNotice(
  { data: replies, isFetching, isError }: ReturnType<typeof useReplies>['query'],
  spotlight: Spotlight | null,
): void {
  const { dict } = useTranslation();
  const checked = useRef<string | null>(null);

  useEffect(() => {
    if (!spotlight || spotlight.isJustSent || checked.current === spotlight.replyId) return;
    if (!replies || isFetching || isError) return;
    checked.current = spotlight.replyId;
    const isThere = replies.some(({ id, isDeleted }) => id === spotlight.replyId && !isDeleted);
    if (!isThere) toast(dict.reviews.replies.replyGone);
  }, [spotlight, replies, isFetching, isError, dict]);
}
