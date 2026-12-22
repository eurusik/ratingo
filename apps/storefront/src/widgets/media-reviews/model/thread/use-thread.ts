'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import type { ReplyTarget } from './reply-thread';
import type { ThreadFocus } from './thread-focus';
import { useReplyOutbox } from './use-reply-outbox';

export interface Spotlight {
  replyId: string;
  isJustSent: boolean;
}

export function useThread(reviewId: string, mediaItemId: string, boardFocus: ThreadFocus | null) {
  const focus = boardFocus?.reviewId === reviewId ? boardFocus : null;
  const [target, setTarget] = useState<ReplyTarget | null>(focus?.target ?? null);
  const [followedFocus, setFollowedFocus] = useState(focus);
  if (focus !== followedFocus) {
    setFollowedFocus(focus);
    if (focus?.target) setTarget(focus.target);
  }
  const [arrived, setArrived] = useState<{ replyId: string; focus: typeof focus } | null>(null);
  const openerRef = useRef<Element | null>(null);
  const onArrived = useCallback((replyId: string) => setArrived({ replyId, focus }), [focus]);
  const outbox = useReplyOutbox(reviewId, mediaItemId, onArrived);
  const spotlight = useMemo<Spotlight | null>(() => {
    if (arrived && arrived.focus === focus) return { replyId: arrived.replyId, isJustSent: true };
    return focus?.replyId ? { replyId: focus.replyId, isJustSent: false } : null;
  }, [arrived, focus]);

  const pick = useCallback((next: ReplyTarget) => {
    openerRef.current = document.activeElement;
    setTarget(next);
  }, []);
  const clearTarget = useCallback(() => setTarget(null), []);
  const cancel = useCallback(() => {
    setTarget(null);
    if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
  }, []);

  return { target, pick, clearTarget, cancel, spotlight, outbox };
}

export type Thread = ReturnType<typeof useThread>;
