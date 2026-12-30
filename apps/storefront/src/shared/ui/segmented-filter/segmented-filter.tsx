'use client';

import type { ReactNode } from 'react';
import { Skeleton, ToggleButton, ToggleButtonGroup, type Key } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { FadingScrollRow } from '../edge-fade/fading-scroll-row';

const SELECTED_OPTION = '[aria-checked="true"]';

const PROMINENT_OPTION =
  'border border-border [--toggle-button-bg:transparent] [--toggle-button-bg-hover:color-mix(in_srgb,var(--default)_60%,transparent)] [--toggle-button-bg-pressed:var(--default)] [--toggle-button-bg-selected:var(--accent)] [--toggle-button-bg-selected-hover:var(--accent-hover)] [--toggle-button-bg-selected-pressed:var(--accent-hover)] [--toggle-button-fg-selected:var(--accent-foreground)] data-[selected=true]:border-accent';

interface SegmentedFilterOption<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  count?: number;
}

interface SegmentedFilterProps<T extends string> {
  label: string;
  options: readonly SegmentedFilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
  descriptionId?: string;
  isDisabled?: boolean;
  isScrollable?: boolean;
  isProminent?: boolean;
  className?: string;
}

export function SegmentedFilter<T extends string>({
  label,
  options,
  value,
  onChange,
  descriptionId,
  isDisabled,
  isScrollable,
  isProminent,
  className,
}: SegmentedFilterProps<T>) {
  const onSelectionChange = (keys: Set<Key>) => {
    const [selected] = keys;
    const option = options.find((candidate) => candidate.id === selected);
    if (option && option.id !== value) onChange(option.id);
  };

  const group = (
    <ToggleButtonGroup
      aria-label={label}
      aria-describedby={descriptionId}
      selectionMode="single"
      disallowEmptySelection
      isDetached
      isDisabled={isDisabled}
      size="sm"
      selectedKeys={[value]}
      onSelectionChange={onSelectionChange}
      className={cn(isScrollable ? 'w-max' : 'px-4', className)}
    >
      {options.map((option) => (
        <ToggleButton
          key={option.id}
          id={option.id}
          className={cn(
            'min-h-tap shrink-0 gap-1.5 rounded-full px-4',
            isProminent && PROMINENT_OPTION,
          )}
        >
          {option.icon}
          {option.label}
          {option.count === undefined ? null : (
            <span className="tabular-nums opacity-70">{option.count}</span>
          )}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );

  if (!isScrollable) return group;
  return (
    <FadingScrollRow
      activeKey={value}
      contentKey={options.map((option) => `${option.id}${option.count ?? ''}`).join()}
      activeSelector={SELECTED_OPTION}
    >
      {group}
    </FadingScrollRow>
  );
}

export function SegmentedFilterSkeleton({ widths }: { widths: readonly string[] }) {
  return (
    <span className="flex gap-1">
      {widths.map((width) => (
        <Skeleton key={width} className={cn('h-11 shrink-0 rounded-full', width)} />
      ))}
    </span>
  );
}
