'use client';

import { useEffect } from 'react';
import { useUpNext } from '@/entities/episode';
import { planLaunchIntro, whenIdleOnFastConnection } from '@/shared/lib';
import { pickLaunchIntroPosters } from '../model/launch-intro-posters';

export function LaunchIntroPlanner({ popularPosters }: { popularPosters: readonly string[] }) {
  const { data, isSignedIn, isResolvingUser } = useUpNext();
  const shows = data?.data;
  const isUndecided = isResolvingUser || (isSignedIn && !shows);

  useEffect(() => {
    if (isUndecided) return;
    return whenIdleOnFastConnection(() => {
      void planLaunchIntro(pickLaunchIntroPosters(shows ?? [], popularPosters, Date.now()));
    });
  }, [isUndecided, shows, popularPosters]);

  return null;
}
