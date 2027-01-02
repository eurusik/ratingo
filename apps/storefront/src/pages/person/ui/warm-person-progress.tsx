'use client';

import { usePathname } from 'next/navigation';
import { useWarmPersonProgress } from '../model/use-person-progress';

export function WarmPersonProgress() {
  useWarmPersonProgress(usePathname() ?? '');
  return null;
}
