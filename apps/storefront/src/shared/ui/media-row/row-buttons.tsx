'use client';

import { Button } from '@heroui/react';
import { Check } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';

interface RowCheckButtonProps {
  label: string;
  onCheck: () => void;
  isChecked?: boolean;
}

export function RowCheckButton({ label, onCheck, isChecked }: RowCheckButtonProps) {
  return (
    <Button
      isIconOnly
      variant="outline"
      aria-label={label}
      aria-pressed={isChecked}
      onPress={onCheck}
      className={cn(
        'size-11 shrink-0 rounded-full border-2',
        isChecked
          ? 'border-accent bg-accent text-accent-foreground'
          : 'border-muted hover:border-accent',
      )}
    >
      <Check aria-hidden className="size-4.5" strokeWidth={2.6} />
    </Button>
  );
}

interface RowTextButtonProps {
  children: string;
  label: string;
  onPress: () => void;
  isPending?: boolean;
  isDisabled?: boolean;
}

export function RowTextButton({
  children,
  label,
  onPress,
  isPending,
  isDisabled,
}: RowTextButtonProps) {
  return (
    <Button
      variant="secondary"
      aria-label={label}
      isPending={isPending}
      isDisabled={isDisabled}
      onPress={onPress}
      className="h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-foreground"
    >
      {children}
    </Button>
  );
}
