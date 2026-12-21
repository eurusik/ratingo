import { addTransitionType, startTransition } from 'react';

export const STEP_FORWARD_TRANSITION = 'step-forward';
export const STEP_BACK_TRANSITION = 'step-back';

export type StepDirection = 'forward' | 'back';

export function changeStep(direction: StepDirection, update: () => void): void {
  startTransition(() => {
    addTransitionType(direction === 'forward' ? STEP_FORWARD_TRANSITION : STEP_BACK_TRANSITION);
    update();
  });
}
