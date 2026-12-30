import type { ReactNode } from 'react';

const BAR =
  'sticky bottom-0 z-10 mt-auto flex flex-col gap-3 bg-overlay pt-3 md:-mb-1 md:pb-1 md:shadow-[0_0.25rem_0_var(--overlay)] max-md:-bottom-2 max-md:-mb-[calc(max(1rem,var(--safe-bottom))+0.5rem)] max-md:pb-[calc(max(1rem,var(--safe-bottom))+0.5rem)]';

interface StepBarProps {
  error?: string | null;
  children: ReactNode;
}

export function StepBar({ error, children }: StepBarProps) {
  return (
    <div data-step-bar className={BAR}>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {children}
    </div>
  );
}
