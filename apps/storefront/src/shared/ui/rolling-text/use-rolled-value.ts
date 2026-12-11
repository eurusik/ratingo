'use client';

import { useEffect, useState } from 'react';

export interface Rolled<T> {
  key: string;
  current: T;
  previous?: T;
  turn: number;
}

export function useRolledValue<T>(value: T, key: string, settleMs: number): Rolled<T> {
  const [rolled, setRolled] = useState<Rolled<T>>({ key, current: value, turn: 0 });
  const isRolling = rolled.previous !== undefined;

  useEffect(() => {
    if (!isRolling) return;
    const timer = setTimeout(
      () => setRolled((latest) => ({ ...latest, previous: undefined })),
      settleMs,
    );
    return () => clearTimeout(timer);
  }, [isRolling, rolled.turn, settleMs]);

  if (rolled.key === key) return rolled.current === value ? rolled : { ...rolled, current: value };
  const next = { key, current: value, previous: rolled.current, turn: rolled.turn + 1 };
  setRolled(next);
  return next;
}
