'use client';

import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

interface UnseenClosing {
  generation: number;
  dropClosing: () => void;
}

export function useUnseenClosing(isOpen: boolean | undefined): UnseenClosing {
  const [generation, setGeneration] = useState(0);
  const dropClosing = useCallback(() => setGeneration((current) => current + 1), []);
  const wasOpenWhenHidden = useRef(false);
  const rememberWhetherOpen = useEffectEvent(() => {
    wasOpenWhenHidden.current = isOpen === true;
  });
  const dropClosingLeftByHide = useEffectEvent(() => {
    if (wasOpenWhenHidden.current && !isOpen) dropClosing();
    wasOpenWhenHidden.current = false;
  });

  useLayoutEffect(() => {
    dropClosingLeftByHide();
    return () => rememberWhetherOpen();
  }, []);

  return { generation, dropClosing };
}
