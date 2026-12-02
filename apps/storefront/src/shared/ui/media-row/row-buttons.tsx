'use client';

import { Button } from '@heroui/react';
import { Check } from 'lucide-react';

interface RowCheckButtonProps {
  label: string;
  onCheck: () => void;
}

export function RowCheckButton({ label, onCheck }: RowCheckButtonProps) {
  return (
    <Button
      isIconOnly
      variant="outline"
      aria-label={label}
      onPress={onCheck}
      className="size-11 shrink-0 rounded-full border-2 border-muted hover:border-accent"
    >
      <Check aria-hidden className="size-4.5" strokeWidth={2.6} />
    </Button>
  );
}

interface RowTextButtonProps {
  children: string;
  label: string;
  onPress: () => void;
}

export function RowTextButton({ children, label, onPress }: RowTextButtonProps) {
  return (
    <Button
      variant="secondary"
      aria-label={label}
      onPress={onPress}
      className="h-11 shrink-0 rounded-full px-3 text-sm font-semibold text-foreground"
    >
      {children}
    </Button>
  );
}
