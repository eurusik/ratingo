'use client';

import { useState } from 'react';
import type { RollDirection } from '@/shared/ui';

export function useRollDirection(order: number, isDone: boolean): RollDirection {
  const [last, setLast] = useState({ order, isDone, direction: 'up' as RollDirection });
  if (last.order === order && last.isDone === isDone) return last.direction;
  const isBack = order < last.order || (order === last.order && last.isDone && !isDone);
  const direction: RollDirection = isBack ? 'down' : 'up';
  setLast({ order, isDone, direction });
  return direction;
}
