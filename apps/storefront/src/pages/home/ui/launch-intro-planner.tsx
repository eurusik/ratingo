'use client';

import { useEffect } from 'react';
import { useUpNext } from '@/entities/episode';
import {
  isLaunchIntroExpected,
  isLaunchIntroPlanned,
  planLaunchIntro,
  whenIdleOnFastConnection,
} from '@/shared/lib';
import { pickLaunchIntroPosters } from '../model/launch-intro-posters';

export function LaunchIntroPlanner({ popularPosters }: { popularPosters: readonly string[] }) {
  const { data, isSignedIn, isResolvingUser } = useUpNext();
  const shows = data?.data;
  const isUndecided = isResolvingUser || (isSignedIn && !shows);

  useEffect(() => {
    if (isUndecided) return;
    const plan = () => {
      void planLaunchIntro(pickLaunchIntroPosters(shows ?? [], popularPosters, Date.now()));
    };
    const isLaunchWaiting = isLaunchIntroExpected() && !isLaunchIntroPlanned();
    if (isLaunchWaiting) return plan();
    return whenIdleOnFastConnection(plan);
  }, [isUndecided, shows, popularPosters]);

  return null;
}
