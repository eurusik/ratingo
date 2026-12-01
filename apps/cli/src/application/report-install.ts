import { type ContainerDescription } from '../domain/container-plan';
import { EXIT, type ExitCode } from '../domain/exit-code';
import { type Install, siteUrl } from '../domain/install';

import { type Card, type Cli } from './ports';

type ReportDeps = Pick<Cli, 'terminal' | 'messages' | 'config' | 'ratingo'>;

const runningCard = (
  { messages }: ReportDeps,
  url: string,
  container: ContainerDescription | null,
): Card => ({
  badge: { text: messages.badgeRunning, tone: 'good' },
  rows: [
    [messages.labelAddress, url],
    ...(container?.version ? [[messages.labelVersion, container.version] as const] : []),
  ],
});

const setupCard = ({ messages }: ReportDeps, url: string, code: string | null): Card => ({
  badge: { text: messages.badgeNeedsSetup, tone: 'attention' },
  rows: [
    [messages.labelOpen, url],
    [messages.labelCode, code ?? messages.codeIsInLogs],
  ],
});

export const reportInstall = async (
  deps: ReportDeps,
  { state, container }: Install,
): Promise<ExitCode> => {
  const { terminal, messages, config, ratingo } = deps;
  const url = siteUrl(config, container);
  switch (state) {
    case 'ready':
      terminal.card(runningCard(deps, url, container), messages.runningAt(url));
      return EXIT.DONE;
    case 'needs-setup': {
      const code = await ratingo.setupCode(config.containerName);
      terminal.card(
        setupCard(deps, url, code),
        code ? messages.needsSetup(url, code) : messages.needsSetupWithoutCode(url),
      );
      return EXIT.DONE;
    }
    case 'starting':
      terminal.problem(messages.stillStarting);
      return EXIT.NOT_READY;
    case 'stopped':
      terminal.problem(messages.isStopped);
      return EXIT.NOT_READY;
    case 'missing':
      terminal.problem(messages.notInstalled);
      return EXIT.NOT_INSTALLED;
  }
};
