import type { ReactNode } from 'react';
import { Mascot } from './mascot';

interface MascotSaysProps {
  title: string;
  text: string;
  children: ReactNode;
}

export function MascotSays({ title, text, children }: MascotSaysProps) {
  return (
    <div className="flex items-end gap-4">
      <Mascot pose="curious" isBelowFold className="w-24 shrink-0 md:w-32" />
      <div className="relative min-w-0 flex-1 rounded-3xl bg-surface p-4 md:max-w-105">
        <span
          aria-hidden
          className="absolute -left-1.5 bottom-8 size-4 rotate-45 rounded-[3px] bg-surface"
        />
        <p className="relative text-base font-bold text-balance">{title}</p>
        <p className="relative mt-1 text-sm leading-relaxed text-pretty text-muted">{text}</p>
        <div className="relative mt-3">{children}</div>
      </div>
    </div>
  );
}
