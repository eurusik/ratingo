'use client';

import { useId, type ReactNode } from 'react';
import { Button } from '@heroui/react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';

export const FOLD_FRAME =
  'rounded-2xl border border-default bg-surface-secondary [--swipeable-row-surface:var(--surface-secondary)]';

export const FOLD_ROW = 'flex h-13 items-center gap-2 px-3.5 text-[15px] font-semibold';

interface FoldProps {
  label: ReactNode;
  icon?: ReactNode;
  level?: 2 | 3;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
}

export function Fold({ label, icon, level, isOpen, onOpenChange, children }: FoldProps) {
  const panelId = useId();
  const toggle = (
    <Button
      variant="ghost"
      fullWidth
      aria-expanded={isOpen}
      aria-controls={panelId}
      onPress={() => onOpenChange(!isOpen)}
      className={cn(
        FOLD_ROW,
        'h-auto min-h-13 justify-start rounded-2xl py-2.5 whitespace-normal text-foreground',
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 text-start leading-snug">{label}</span>
      <ChevronDown
        aria-hidden
        className={cn(
          'size-4 shrink-0 text-muted transition-transform motion-reduce:transition-none',
          isOpen && 'rotate-180',
        )}
      />
    </Button>
  );
  const Heading = level === 3 ? 'h3' : 'h2';

  return (
    <>
      {level ? <Heading>{toggle}</Heading> : toggle}
      <div id={panelId} className={cn('flex flex-col gap-3 px-3.5', isOpen && 'pb-2')}>
        {isOpen ? children : null}
      </div>
    </>
  );
}
