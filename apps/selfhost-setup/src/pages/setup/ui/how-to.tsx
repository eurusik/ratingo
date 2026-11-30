import { useId, type ReactNode } from 'react';

interface HowToProps {
  title: string;
  steps: ReactNode[];
}

export function HowTo({ title, steps }: HowToProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-2xl bg-default/60 p-4"
    >
      <h2 id={titleId} className="text-sm font-semibold">
        {title}
      </h2>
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
    </section>
  );
}
