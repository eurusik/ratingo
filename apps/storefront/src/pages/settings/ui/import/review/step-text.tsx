import type { ReactNode } from 'react';
import { StepHeading, STEP_TITLE } from '../step-heading';

interface StepTextProps {
  title: string;
  text?: ReactNode;
  isDesktop: boolean;
}

export function StepText({ title, text, isDesktop }: StepTextProps) {
  return (
    <div className="flex flex-col gap-1.5 md:gap-1">
      <StepHeading className={isDesktop ? 'text-[22px] font-extrabold' : STEP_TITLE}>
        {title}
      </StepHeading>
      {text ? <p className="text-[15px] leading-snug text-muted">{text}</p> : null}
    </div>
  );
}
