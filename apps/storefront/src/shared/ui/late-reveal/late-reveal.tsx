'use client';

import { useEffect, useState, type ReactNode } from 'react';

export const LATE_REVEAL_MS = 400;

export function LateReveal({ children }: { children: ReactNode }) {
  const [isLate, setIsLate] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsLate(true), LATE_REVEAL_MS);
    return () => clearTimeout(timer);
  }, []);

  return isLate ? children : null;
}
