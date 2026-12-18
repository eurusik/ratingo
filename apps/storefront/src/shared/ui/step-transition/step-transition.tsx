import { ViewTransition, type ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { STEP_BACK_TRANSITION, STEP_FORWARD_TRANSITION } from '@/shared/lib';

const ENTER_BY_DIRECTION = {
  [STEP_FORWARD_TRANSITION]: 'step-push-enter',
  [STEP_BACK_TRANSITION]: 'step-pop-enter',
  default: 'none',
};

const EXIT_BY_DIRECTION = {
  [STEP_FORWARD_TRANSITION]: 'step-push-exit',
  [STEP_BACK_TRANSITION]: 'step-pop-exit',
  default: 'none',
};

interface StepTransitionProps {
  stepKey: string;
  className?: string;
  children: ReactNode;
}

export function StepTransition({ stepKey, className, children }: StepTransitionProps) {
  return (
    <ViewTransition
      key={stepKey}
      enter={ENTER_BY_DIRECTION}
      exit={EXIT_BY_DIRECTION}
      default="none"
    >
      <div className={cn('bg-background', className)}>{children}</div>
    </ViewTransition>
  );
}
