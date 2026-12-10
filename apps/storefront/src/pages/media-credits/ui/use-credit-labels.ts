'use client';

import { useMemo } from 'react';
import { useTranslation } from '@/shared/i18n';
import type { CreditLabels } from '../model/credit-labels';

export function useCreditLabels(): CreditLabels {
  const { dict, locale } = useTranslation();
  const copy = dict.credits;
  return useMemo(() => ({ copy, locale }), [copy, locale]);
}
