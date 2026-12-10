'use client';

import { useReplayFollowAfterSignIn } from '../model/pending-follow';

export function PendingFollowReplay() {
  useReplayFollowAfterSignIn();
  return null;
}
