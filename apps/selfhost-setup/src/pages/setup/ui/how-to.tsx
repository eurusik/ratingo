import type { ReactNode } from 'react';

export function HowToSteps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol role="list" className="flex flex-col gap-3">
      {steps.map((step, index) => (
        <li key={index} className="flex gap-3 text-sm leading-relaxed">
          <span
            aria-hidden
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground"
          >
            {index + 1}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2 text-pretty">{step}</div>
        </li>
      ))}
    </ol>
  );
}
