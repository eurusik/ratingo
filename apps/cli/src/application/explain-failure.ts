import { type PortBinding } from '../domain/container-plan';

import { type Cli, type RuntimeFailure } from './ports';

type ExplainDeps = Pick<Cli, 'terminal' | 'messages'>;

export interface PortInQuestion {
  port: PortBinding;
  canBeChosen: boolean;
}

export const explainRuntimeFailure = (
  { terminal, messages }: ExplainDeps,
  failure: RuntimeFailure,
  { port, canBeChosen }: PortInQuestion,
): void => {
  switch (failure.reason) {
    case 'port-busy':
      terminal.problem(
        canBeChosen
          ? messages.portBusy(port.hostPort)
          : messages.portBusyForExisting(port.hostPort),
      );
      return;
    case 'disk-full':
      terminal.problem(messages.diskFull);
      return;
    case 'other':
      terminal.problem(messages.dockerSaid(failure.detail));
  }
};
