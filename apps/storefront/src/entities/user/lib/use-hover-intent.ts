'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useCloseOnHide } from '@/shared/lib';

const OPEN_DELAY_MS = 400;
const CLOSE_DELAY_MS = 150;

export function useHoverIntent() {
  const [isOpen, setIsOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const settle = useCallback((next: boolean, delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIsOpen(next), delay);
  }, []);
  const enter = useCallback(() => settle(true, OPEN_DELAY_MS), [settle]);
  const leave = useCallback(() => settle(false, CLOSE_DELAY_MS), [settle]);
  const set = useCallback((next: boolean) => {
    clearTimeout(timer.current);
    setIsOpen(next);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);
  useCloseOnHide(setIsOpen);

  return { isOpen, enter, leave, set };
}
