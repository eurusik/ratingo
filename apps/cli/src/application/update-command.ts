import { isNewerVersion } from '../domain/command-version';

import { type Cli } from './ports';

type UpdateCommandDeps = Pick<Cli, 'config' | 'command' | 'releases' | 'terminal' | 'messages'>;

export const updateCommand = async ({
  config,
  command,
  releases,
  terminal,
  messages,
}: UpdateCommandDeps): Promise<void> => {
  if (!config.updatesCommand || command.version === null) return;
  const latest = await releases.latestVersion();
  if (latest === null || !isNewerVersion(latest, command.version)) return;

  const outcome = await terminal.whileWaiting(messages.updatingCommand, () =>
    releases.replaceCommand(),
  );
  terminal.note(
    outcome === 'replaced'
      ? messages.commandUpdated(latest)
      : messages.commandUpdateIsManual(latest),
  );
};
