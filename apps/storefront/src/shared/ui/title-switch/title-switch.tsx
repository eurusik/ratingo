'use client';

import type { MouseEvent } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { isPlainClick } from '@/shared/lib';
import { InPlaceLink } from '../in-place-link/in-place-link';

interface TitleSwitchOption<T extends string> {
  id: T;
  label: string;
  href: string;
}

interface TitleSwitchProps<T extends string> {
  label: string;
  options: readonly TitleSwitchOption<T>[];
  value: T;
  onSelect: (id: T) => void;
  className?: string;
}

export const TITLE_SWITCH_SCALE =
  'gap-3 whitespace-nowrap text-[length:clamp(20px,calc(13.5vw-20.65px),32px)] md:gap-5 md:text-4xl';

const TITLE_LINK =
  'flex min-h-tap items-center rounded-lg leading-tight font-extrabold tracking-tight text-muted no-underline transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-[current=page]:text-foreground';

export function TitleSwitch<T extends string>({
  label,
  options,
  value,
  onSelect,
  className,
}: TitleSwitchProps<T>) {
  const selectInPlace = (id: T) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    if (id !== value) onSelect(id);
  };

  return (
    <nav aria-label={label} className={cn('flex items-baseline', TITLE_SWITCH_SCALE, className)}>
      {options.map((option) => (
        <InPlaceLink
          key={option.id}
          href={option.href}
          onClick={selectInPlace(option.id)}
          aria-current={option.id === value ? 'page' : undefined}
          className={TITLE_LINK}
        >
          {option.label}
        </InPlaceLink>
      ))}
    </nav>
  );
}
