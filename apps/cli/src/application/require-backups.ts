import { EXIT, type ExitCode } from '../domain/exit-code';
import { type Install } from '../domain/install';

import { type Cli } from './ports';
import { reportInstall } from './report-install';

type RequireDeps = Pick<Cli, 'ratingo' | 'config' | 'terminal' | 'messages'>;

export type BackupReadiness = { ready: true } | { ready: false; exitCode: ExitCode };

const refuse = (exitCode: ExitCode): BackupReadiness => ({ ready: false, exitCode });

export const requireBackups = async (
  deps: RequireDeps,
  install: Install,
): Promise<BackupReadiness> => {
  const { ratingo, config, terminal, messages } = deps;
  if (install.state === 'missing' || install.state === 'stopped') {
    return refuse(await reportInstall(deps, install));
  }
  if (install.state !== 'ready') {
    terminal.problem(messages.notReadyYet);
    return refuse(EXIT.NOT_READY);
  }
  if (await ratingo.handlesBackups(config.containerName)) return { ready: true };
  terminal.problem(messages.backupNeedsUpdate);
  return refuse(EXIT.FAILED);
};
