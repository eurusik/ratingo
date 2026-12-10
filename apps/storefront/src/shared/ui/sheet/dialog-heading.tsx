import type { ReactNode } from 'react';

interface DialogHeadingProps {
  heading: ReactNode;
  leading?: ReactNode;
  description?: string;
}

export function DialogHeading({ heading, leading, description }: DialogHeadingProps) {
  if (!leading && !description) return heading;
  return (
    <div className="flex items-center gap-3.5 pe-8">
      {leading}
      <div className="flex min-w-0 flex-col gap-0.5">
        {heading}
        {description ? <p className="text-sm text-muted">{description}</p> : null}
      </div>
    </div>
  );
}
