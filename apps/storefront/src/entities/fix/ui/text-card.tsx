import type { ReactNode } from 'react';
import { FixCard, type CardTone } from './fix-card';

interface TextCardProps {
  label: ReactNode;
  tone?: CardTone;
  text: string | null;
  emptyText: string;
}

export function TextCard({ label, tone, text, emptyText }: TextCardProps) {
  return (
    <FixCard label={label} tone={tone}>
      {text ? (
        <p className="text-[15px] leading-normal break-words whitespace-pre-line">{text}</p>
      ) : (
        <p className="text-[15px] leading-normal text-muted">{emptyText}</p>
      )}
    </FixCard>
  );
}
