'use client';

import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

export function useFreshAfterHide(isOpen: boolean | undefined): number {
  const [generation, setGeneration] = useState(0);
  const wasOpenWhenHidden = useRef(false);
  const rememberWhetherOpen = useEffectEvent(() => {
    wasOpenWhenHidden.current = isOpen === true;
  });
  const dropUnfinishedClosing = useEffectEvent(() => {
    if (wasOpenWhenHidden.current && !isOpen) setGeneration((current) => current + 1);
    wasOpenWhenHidden.current = false;
  });

  useLayoutEffect(() => {
    dropUnfinishedClosing();
    return () => rememberWhetherOpen();
  }, []);

  return generation;
}
