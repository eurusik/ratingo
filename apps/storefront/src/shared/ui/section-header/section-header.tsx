import type { ReactNode } from 'react';

export const SECTION_COUNT = 'ms-2 text-[15px] font-normal text-muted tabular-nums';

interface SectionHeaderProps {
  id: string;
  title: ReactNode;
  level?: 2 | 3;
  caption?: ReactNode;
  trailing?: ReactNode;
}

export function SectionHeader({ id, title, level = 2, caption, trailing }: SectionHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3';

  return (
    <div className="flex flex-col gap-0.5 px-4 md:px-0">
      <div className="flex min-h-tap items-center justify-between gap-3">
        <Heading id={id} className="min-w-0 text-xl font-extrabold tracking-tight text-balance">
          {title}
        </Heading>
        {trailing ? <div className="flex shrink-0 items-center gap-3">{trailing}</div> : null}
      </div>
      {caption ? <p className="text-xs text-muted">{caption}</p> : null}
    </div>
  );
}
