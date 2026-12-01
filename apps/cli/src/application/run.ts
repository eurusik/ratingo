import { portOf } from '../domain/container-plan';
import { EXIT, type ExitCode } from '../domain/exit-code';
import { type Command, type Invocation } from '../domain/invocation';

import { backup } from './backup';
import { explainRuntimeFailure } from './explain-failure';
import { logs, status, version } from './inspect';
import { repairInterruptedUpdate, wasUpdateInterrupted } from './interrupted-update';
import { explainMisuse } from './messages';
import { type Cli, Interrupted, RuntimeFailure } from './ports';
import { restore } from './restore';
import { readStanding } from './standing';
import { start } from './start';
import { stop } from './stop';
import { uninstall } from './uninstall';
import { update } from './update';
import { updateCommand } from './update-command';

type DockerCommand = Exclude<Command, { kind: 'help' }>;

const READ_ONLY: ReadonlyArray<Command['kind']> = ['status', 'logs', 'version'];

const updateEverything = async (cli: Cli): Promise<ExitCode> => {
  const exitCode = await update(cli);
  if (exitCode === EXIT.DONE) await updateCommand(cli);
  return exitCode;
};

const dispatch = (cli: Cli, command: DockerCommand): Promise<ExitCode> => {
  switch (command.kind) {
    case 'start':
      return start(cli);
    case 'stop':
      return stop(cli);
    case 'update':
      return updateEverything(cli);
    case 'backup':
      return backup(cli, command.folder);
    case 'restore':
      return restore(cli, command.file);
    case 'status':
      return status(cli);
    case 'logs':
      return logs(cli);
    case 'version':
      return version(cli);
    case 'uninstall':
      return uninstall(cli);
  }
};

const runtimeProblem = async ({ runtime, messages }: Cli): Promise<string | null> => {
  switch (await runtime.availability()) {
    case 'missing':
      return messages.dockerMissing;
    case 'not-running':
      return messages.dockerNotRunning;
    case 'no-permission':
      return messages.dockerNoPermission;
    case 'ready':
      return null;
  }
};

const perform = async (cli: Cli, command: DockerCommand): Promise<ExitCode> => {
  const { terminal, messages } = cli;
  if (!READ_ONLY.includes(command.kind)) {
    await repairInterruptedUpdate(cli);
  } else if (await wasUpdateInterrupted(cli)) {
    terminal.problem(messages.updateWasInterrupted);
    return EXIT.NOT_READY;
  }
  return dispatch(cli, command);
};

const explain = async (cli: Cli, failure: RuntimeFailure): Promise<void> => {
  const { runtime, config } = cli;
  let existing = null;
  try {
    existing = await runtime.describe(config.containerName);
  } catch (error) {
    if (!(error instanceof RuntimeFailure)) throw error;
  }
  explainRuntimeFailure(cli, failure, {
    port: portOf(config, existing),
    canBeChosen: existing === null,
  });
};

export const runCommand = async (cli: Cli, invocation: Invocation): Promise<ExitCode> => {
  const { terminal, messages } = cli;
  if (!invocation.ok) {
    terminal.problem(explainMisuse(messages, invocation.misuse));
    return EXIT.MISUSE;
  }
  if (invocation.command.kind === 'help') {
    await terminal.help(messages.help, {
      commandVersion: cli.command.version,
      standing: () => readStanding(cli),
    });
    return EXIT.DONE;
  }

  const { command } = cli;
  if (invocation.command.kind === 'version' && command.version !== null) {
    terminal.note(messages.commandVersionIs(command.version));
  }
  try {
    const problem = await runtimeProblem(cli);
    if (problem !== null) {
      terminal.problem(problem);
      return EXIT.FAILED;
    }
    return await perform(cli, invocation.command);
  } catch (error) {
    if (error instanceof Interrupted) {
      terminal.problem(messages.interrupted);
      return EXIT.INTERRUPTED;
    }
    if (!(error instanceof RuntimeFailure)) throw error;
    await explain(cli, error);
    return cli.interruptions.interrupted ? EXIT.INTERRUPTED : EXIT.FAILED;
  }
};
