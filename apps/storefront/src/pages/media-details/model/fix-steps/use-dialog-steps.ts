'use client';

import { useCallback, useState } from 'react';
import { isBackShownByBrowser } from '@ratingo/ui/overlay';

type StepMotion = 'forward' | 'back' | 'instant';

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
    const motion = isBackShownByBrowser() ? 'instant' : 'back';
    setPath((path) => ({ opened: path.opened.slice(0, -1), motion }));
  }, []);
  const goToFirst = useCallback(() => setPath({ opened: [], motion: 'back' }), []);
  const arriveAt = useCallback(
    (next: Step, passed?: Step) => {
      setPath((path) => {
        const visited = [first, ...path.opened].lastIndexOf(next);
        return visited >= 0
          ? { opened: path.opened.slice(0, visited), motion: 'back' }
          : {
              opened: [...path.opened.filter((step) => step !== passed), next],
              motion: 'forward',
            };
      });
    },
    [first],
  );

  return {
    step: opened.at(-1) ?? first,
    previousStep: opened.at(-2) ?? first,
    openedSteps: opened.length,
    motion,
    goForward,
    goBack,
    goToFirst,
    arriveAt,
  };
}
