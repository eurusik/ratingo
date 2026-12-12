'use client';

import { Button } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { CheckGlyph, type CheckMotion } from '@/shared/ui';
import type { CheckLook } from '../model/up-next-card-motion';

interface UpNextCheckProps {
  look: CheckLook;
  isPopping: boolean;
  label: string;
  isDisabled: boolean;
  onCheck: () => void;
}

const PRESS =
  'transition-transform duration-180 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[pressed=true]:[transform:scale(0.88)] motion-reduce:transition-none motion-reduce:data-[pressed=true]:[transform:none]';

const MOTION: Record<CheckLook, CheckMotion | undefined> = {
  idle: undefined,
  marked: 'draw',
  failed: 'undraw',
};

export function UpNextCheck({ look, isPopping, label, isDisabled, onCheck }: UpNextCheckProps) {
  const isMarked = look === 'marked';

  return (
    <Button
      isIconOnly
      variant="ghost"
      aria-label={label}
      aria-pressed={isMarked}
      isDisabled={isDisabled}
      onPress={onCheck}
      className={cn(
        'relative size-11 shrink-0 rounded-full bg-transparent p-0 text-foreground hover:bg-foreground/8 data-[disabled=true]:opacity-100',
        PRESS,
        isPopping && 'motion-safe:animate-check-pop',
      )}
    >
      <CheckGlyph
        isOn={isMarked}
        tone="success"
        motion={MOTION[look]}
        idleTickClassName="stroke-current"
      />
    </Button>
  );
}
