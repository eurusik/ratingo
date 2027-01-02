'use client';

import type { MouseEvent } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { isPlainClick } from '@/shared/lib';
import { InPlaceLink } from '../in-place-link/in-place-link';

type TitleSwitchSize = 'page' | 'section';

interface TitleSwitchOption<T extends string> {
  id: T;
  label: string;
  href?: string;
}

interface TitleSwitchProps<T extends string> {
  label: string;
  options: readonly TitleSwitchOption<T>[];
  value: T;
  onSelect: (id: T) => void;
  size?: TitleSwitchSize;
  className?: string;
}

const SWITCH_SCALE: Record<TitleSwitchSize, string> = {
  page: 'gap-3 whitespace-nowrap text-[length:clamp(20px,calc(13.5vw-20.65px),32px)] md:gap-5 md:text-4xl',
  section: '-my-2 gap-4 whitespace-nowrap text-xl md:gap-5 md:text-2xl',
};

const TITLE_OPTION =
  'flex min-h-tap items-center rounded-lg leading-tight font-extrabold tracking-tight text-muted no-underline transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus aria-[current=page]:text-foreground aria-[current=true]:text-foreground';

export function TitleSwitch<T extends string>({
  label,
  options,
  value,
  onSelect,
  size = 'page',
  className,
}: TitleSwitchProps<T>) {
  const select = (id: T) => {
    if (id !== value) onSelect(id);
  };
  const selectInPlace = (id: T) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    select(id);
  };

  return (
    <nav aria-label={label} className={cn('flex items-baseline', SWITCH_SCALE[size], className)}>
      {options.map((option) =>
        option.href === undefined ? (
          <button
            key={option.id}
            type="button"
            onClick={() => select(option.id)}
            aria-current={option.id === value ? 'true' : undefined}
            className={TITLE_OPTION}
          >
            {option.label}
          </button>
        ) : (
          <InPlaceLink
            key={option.id}
            href={option.href}
            onClick={selectInPlace(option.id)}
            aria-current={option.id === value ? 'page' : undefined}
            className={TITLE_OPTION}
          >
            {option.label}
          </InPlaceLink>
        ),
      )}
    </nav>
  );
}
