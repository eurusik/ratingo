'use client';

import { useCallback, useState } from 'react';

type StepMotion = 'forward' | 'back';

interface StepPath<Step> {
  opened: readonly Step[];
  motion?: StepMotion;
}

export function useDialogSteps<Step extends string>(first: Step) {
  const [{ opened, motion }, setPath] = useState<StepPath<Step>>({ opened: [] });
  const goForward = useCallback((next: Step) => {
    setPath((path) => ({ opened: [...path.opened, next], motion: 'forward' }));
  }, []);
  const goBack = useCallback(() => {
    setPath((path) => ({ opened: path.opened.slice(0, -1), motion: 'back' }));
  }, []);
  const goToFirst = useCallback(() => setPath({ opened: [], motion: 'back' }), []);

  return {
    step: opened.at(-1) ?? first,
    openedSteps: opened.length,
    motion,
    goForward,
    goBack,
    goToFirst,
  };
}
