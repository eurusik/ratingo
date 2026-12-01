import { messagesIn } from './application/messages';
import { runCommand } from './application/run';
import { configFrom } from './domain/config';
import { EXIT } from './domain/exit-code';
import { parseInvocation } from './domain/invocation';
import { DockerCli } from './infrastructure/docker-cli';
import { dockerProcess } from './infrastructure/docker-process';
import { DockerRatingo } from './infrastructure/docker-ratingo';
import { Interruption } from './infrastructure/interrupt-handling';
import { builtAsset, builtVersion } from './infrastructure/build-info';
import { DownloadedReleases } from './infrastructure/downloaded-releases';
import { installedCommand, nodeHostFiles, systemClock } from './infrastructure/node-host';
import { NodeTerminal } from './infrastructure/node-terminal';
import { lookFor } from './infrastructure/terminal-look';

const ARGUMENTS_START = 2;

const main = async (): Promise<void> => {
  const invocation = parseInvocation(process.argv.slice(ARGUMENTS_START));
  const config = configFrom(process.env);
  const messages = messagesIn(config.language);

  const leave = (exitCode: number): never => {
    terminal.release();
    process.exit(exitCode);
  };
  const interruption = new Interruption({
    announce: () => terminal.problem(messages.finishingStep),
    exitAtOnce: () => leave(EXIT.INTERRUPTED),
  });
  const terminal = new NodeTerminal({
    quiet: invocation.options.quiet,
    streams: { stdin: process.stdin, stdout: process.stdout, stderr: process.stderr },
    looks: {
      stdout: lookFor(process.env, process.stdout.isTTY === true, process.platform),
      stderr: lookFor(process.env, process.stderr.isTTY === true, process.platform),
    },
    interruptedAtQuestion: () => interruption.interrupt(),
  });
  const docker = dockerProcess({
    environment: process.env,
    platform: process.platform,
    interruption,
  });
  interruption.listenTo(process);

  try {
    const exitCode = await runCommand(
      {
        config,
        messages,
        options: invocation.options,
        shell: process.env,
        command: installedCommand(process.execPath, process.env.PATH, builtVersion()),
        releases: new DownloadedReleases({
          releasesUrl: config.releasesUrl,
          asset: builtAsset(),
          commandPath: process.execPath,
          interruption,
        }),
        runtime: new DockerCli(docker),
        ratingo: new DockerRatingo(docker),
        terminal,
        files: nodeHostFiles,
        clock: systemClock,
        interruptions: interruption,
      },
      invocation,
    );
    leave(exitCode);
  } catch (error) {
    terminal.problem(messages.unexpected(error instanceof Error ? error.message : String(error)));
    leave(EXIT.FAILED);
  }
};

void main();
