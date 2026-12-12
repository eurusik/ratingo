'use client';

import { useCallback, useState } from 'react';
import type { Episode } from '@/entities/episode';

export interface OpenedEpisode {
  episode?: Episode;
  returnTo?: Episode;
  open: (episode: Episode) => void;
  close: () => void;
  dismiss: () => void;
  returned: () => void;
}

export function useOpenedEpisode(): OpenedEpisode {
  const [episode, setEpisode] = useState<Episode>();
  const [returnTo, setReturnTo] = useState<Episode>();

  const open = useCallback((target: Episode) => setEpisode(target), []);
  const close = useCallback(() => {
    setReturnTo(episode);
    setEpisode(undefined);
  }, [episode]);
  const dismiss = useCallback(() => {
    setReturnTo(undefined);
    setEpisode(undefined);
  }, []);
  const returned = useCallback(() => setReturnTo(undefined), []);

  return { episode, returnTo, open, close, dismiss, returned };
}
