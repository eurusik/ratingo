'use client';

import { SearchField, Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';

const SEARCH_HEIGHT = 'h-12';

interface ListSearchProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

export function ListSearch({ label, placeholder, value, onChange }: ListSearchProps) {
  return (
    <SearchField aria-label={label} value={value} onChange={onChange} variant="secondary" fullWidth>
      <SearchField.Group className={SEARCH_HEIGHT}>
        <SearchField.SearchIcon />
        <SearchField.Input
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        <SearchField.ClearButton className="phone-tap-target" />
      </SearchField.Group>
    </SearchField>
  );
}

export function ListSearchSkeleton() {
  return <Skeleton className={cn(SEARCH_HEIGHT, 'w-full rounded-full')} />;
}
