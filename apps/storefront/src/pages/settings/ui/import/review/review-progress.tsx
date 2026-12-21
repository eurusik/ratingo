'use client';

import { Button } from '@heroui/react';
import { interpolate, useTranslation } from '@/shared/i18n';

interface ReviewProgressProps {
  label?: string;
  total: number;
  onShowAll: () => void;
}

export function ReviewProgress({ label, total, onShowAll }: ReviewProgressProps) {
  const { dict } = useTranslation();

  return (
    <div className="flex items-center justify-between gap-3 md:justify-end">
      <p className="text-[13px] font-semibold text-muted tabular-nums md:sr-only">{label}</p>
      <Button
        variant="ghost"
        size="sm"
        onPress={onShowAll}
        className="h-11 rounded-full px-2 text-[13px] font-semibold text-accent md:h-9 md:text-sm"
      >
        {interpolate(dict.settings.import.review.all, { count: total })}
      </Button>
    </div>
  );
}
