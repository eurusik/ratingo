'use client';

import { useCallback, useRef, useState } from 'react';
import type { ReplyTarget } from './reply-thread';
import { useReplyOutbox } from './use-reply-outbox';

export function useThread(reviewId: string, mediaItemId: string) {
  const [target, setTarget] = useState<ReplyTarget | null>(null);
  const [arrivedId, setArrivedId] = useState<string | null>(null);
  const openerRef = useRef<Element | null>(null);
  const outbox = useReplyOutbox(reviewId, mediaItemId, setArrivedId);

  const pick = useCallback((next: ReplyTarget) => {
    openerRef.current = document.activeElement;
    setTarget(next);
  }, []);
  const clearTarget = useCallback(() => setTarget(null), []);
  const cancel = useCallback(() => {
    setTarget(null);
    if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
  }, []);

  return { target, pick, clearTarget, cancel, arrivedId, outbox };
}

export type Thread = ReturnType<typeof useThread>;
