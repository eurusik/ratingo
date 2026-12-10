import type { ReactNode } from 'react';

export function HeadingCount({ children }: { children: ReactNode }) {
  return <span className="ms-2 font-semibold text-muted tabular-nums">{children}</span>;
}
