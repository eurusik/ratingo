import {
  SETUP_FORM_ERROR,
  SETUP_REFUSAL,
  type SetupForm,
  type SetupProblem,
} from '../domain/setup-form';

import { type SetupRequest } from './ports';
import { checkSetupStep, submitSetup, type SubmitSetupDeps } from './submit-setup';

export const MAX_WRONG_CODES = 30;

export class SetupSession {
  private wrongCodes = 0;
  private isBusy = false;

  constructor(
    private readonly deps: SubmitSetupDeps,
    private readonly onAccepted: (request: SetupRequest) => void,
  ) {}

  check(form: SetupForm): Promise<SetupProblem | null> {
    return this.oneAtATime(() => checkSetupStep(form, this.deps));
  }

  submit(form: SetupForm): Promise<SetupProblem | null> {
    return this.oneAtATime(async () => {
      const submission = await submitSetup(form, this.deps);
      if (!submission.ok) return submission.problem;
      this.onAccepted(submission.request);
      return null;
    });
  }

  private async oneAtATime(
    decide: () => Promise<SetupProblem | null>,
  ): Promise<SetupProblem | null> {
    if (this.wrongCodes >= MAX_WRONG_CODES) return SETUP_REFUSAL.TOO_MANY_ATTEMPTS;
    if (this.isBusy) return SETUP_REFUSAL.BUSY;
    this.isBusy = true;
    try {
      const problem = await decide();
      if (problem === SETUP_FORM_ERROR.WRONG_CODE) this.wrongCodes += 1;
      return problem;
    } finally {
      this.isBusy = false;
    }
  }
}
