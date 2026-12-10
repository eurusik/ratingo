'use client';

import { ArrowUpDown } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { GhostSelectMenu } from '@/shared/ui';
import type { BrowseSort } from '../model/browse-state';

interface SortMenuProps {
  options: readonly BrowseSort[];
  value: BrowseSort;
  onChange: (next: BrowseSort) => void;
}

export function SortMenu({ options, value, onChange }: SortMenuProps) {
  const { dict } = useTranslation();
  const labels = dict.browse.sort;

  return (
    <GhostSelectMenu
      label={labels.label}
      options={options.map((option) => ({
        id: option,
        label: labels[option].label,
        hint: labels[option].hint,
      }))}
      value={value}
      onChange={onChange}
      icon={<ArrowUpDown aria-hidden className="size-4 text-muted" />}
      popoverClassName="min-w-64"
    />
  );
}
