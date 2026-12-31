import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';

export type CardTone = 'plain' | 'accent';

const TONE: Record<CardTone, { card: string; label: string }> = {
  plain: { card: 'bg-surface-secondary', label: 'text-muted' },
  accent: { card: 'bg-accent-soft', label: 'text-accent' },
};

interface FixCardProps {
  label: ReactNode;
  tone?: CardTone;
  className?: string;
  children: ReactNode;
}

export function FixCard({ label, tone = 'plain', className, children }: FixCardProps) {
  return (
    <div className={cn('flex flex-col gap-1.5 rounded-[20px] p-4', TONE[tone].card, className)}>
      <p className={cn('text-[13px] font-semibold', TONE[tone].label)}>{label}</p>
      {children}
    </div>
  );
}
