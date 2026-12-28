import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';

type TextCardTone = 'plain' | 'accent';

const TONE: Record<TextCardTone, { card: string; label: string }> = {
  plain: { card: 'bg-surface-secondary', label: 'text-muted' },
  accent: { card: 'bg-accent-soft', label: 'text-accent' },
};

interface TextCardProps {
  label: ReactNode;
  tone?: TextCardTone;
  text: string | null;
  emptyText: string;
}

export function TextCard({ label, tone = 'plain', text, emptyText }: TextCardProps) {
  return (
    <div className={cn('flex flex-col gap-1.5 rounded-[20px] p-4', TONE[tone].card)}>
      <p className={cn('text-[13px] font-semibold', TONE[tone].label)}>{label}</p>
      {text ? (
        <p className="text-[15px] leading-normal break-words whitespace-pre-line">{text}</p>
      ) : (
        <p className="text-[15px] leading-normal text-muted">{emptyText}</p>
      )}
    </div>
  );
}
