import type { LucideIcon } from 'lucide-react';

interface Highlight {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  text: string;
}

export function HighlightList({ highlights }: { highlights: readonly Highlight[] }) {
  return (
    <ul role="list" className="flex flex-col gap-4">
      {highlights.map(({ key, icon: Icon, tone, title, text }) => (
        <li key={key} className="flex items-start gap-3.5">
          <span
            aria-hidden
            className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-white ${tone}`}
          >
            <Icon className="size-5" strokeWidth={2} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5 pt-px">
            <span className="text-base font-bold text-foreground">{title}</span>
            <span className="text-sm leading-snug text-muted">{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
