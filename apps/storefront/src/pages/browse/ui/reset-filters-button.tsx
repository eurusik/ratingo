'use client';

import { Button } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { SheetAction } from '@/shared/ui';
import { NO_FILTERS, activeFilterCount, type BrowseFilters } from '../model/browse-state';

interface ResetFiltersButtonProps {
  filters: BrowseFilters;
  variant: 'ghost' | 'secondary';
  onReset: (next: BrowseFilters) => void;
}

export function ResetFiltersButton({ filters, variant, onReset }: ResetFiltersButtonProps) {
  const { dict } = useTranslation();
  const isDisabled = activeFilterCount(filters) === 0;
  const reset = () => onReset(NO_FILTERS);

  if (variant === 'secondary') {
    return (
      <SheetAction variant="secondary" fullWidth={false} isDisabled={isDisabled} onPress={reset}>
        {dict.browse.filters.reset}
      </SheetAction>
    );
  }
  return (
    <Button variant="ghost" size="sm" isDisabled={isDisabled} onPress={reset}>
      {dict.browse.filters.reset}
    </Button>
  );
}
