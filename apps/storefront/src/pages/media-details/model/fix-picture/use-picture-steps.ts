'use client';

import { useCallback, useState } from 'react';

export type PictureStep = 'grid' | 'languages' | 'preview' | 'conflict';

type StepMotion = 'forward' | 'back';

export function usePictureSteps() {
  const [{ step, motion }, setPlace] = useState<{ step: PictureStep; motion?: StepMotion }>({
    step: 'grid',
  });
  const goForward = useCallback((next: PictureStep) => {
    setPlace({ step: next, motion: 'forward' });
  }, []);
  const goToGrid = useCallback(() => setPlace({ step: 'grid', motion: 'back' }), []);

  return { step, motion, goForward, goToGrid };
}
