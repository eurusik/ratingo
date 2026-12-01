import { messagesIn } from '../application/messages';
import {
  BackupNotLocated,
  type Card,
  type Cli,
  type HelpHeading,
  type Standing,
  type CommandReleases,
  type CommandReplacement,
  type ContainerRuntime,
  Interrupted,
  type Interruptions,
  type PullProgress,
  RefusedByRatingo,
  type RunningRatingo,
  type RuntimeAvailability,
  RuntimeFailure,
  type RuntimeFailureReason,
  type Terminal,
} from '../application/ports';
import { runCommand } from '../application/run';
import { configFrom, type Environment } from '../domain/config';
import { type ContainerDescription, type ContainerPlan } from '../domain/container-plan';
import { type ExitCode } from '../domain/exit-code';
import { type RestoreOutcome, type RunningPhase } from '../domain/install';
import { type Options, parseInvocation } from '../domain/invocation';

export const IMAGE = 'ghcr.io/eurusik/ratingo:latest';
export const COMMAND_VERSION = '2.4.1';
export const NOW = new Date('2026-12-01T03:00:00Z');

const OLD_IMAGE_ID = 'sha256:old';

export class FakeRuntime implements ContainerRuntime {
  readonly containers = new Map<string, ContainerDescription>();
  readonly images = new Map<string, string>();
  readonly calls: string[] = [];
  available: RuntimeAvailability = 'ready';
  logText = '';
  pullSucceeds = true;
  pullProgress: PullProgress[] = [];
  pulledImageId: string | null = null;
  createFailure: RuntimeFailureReason | null = null;
  startFailure: RuntimeFailureReason | null = null;

  install(name: string, description: Partial<ContainerDescription> = {}): void {
    this.containers.set(name, {
      running: true,
      image: IMAGE,
      imageId: OLD_IMAGE_ID,
      version: '2.3.1',
      settings: {},
      port: { hostAddress: null, hostPort: '8080' },
      data: { kind: 'volume', source: 'ratingo' },
      ...description,
    });
  }

  availability = async (): Promise<RuntimeAvailability> => this.available;

  describe = async (name: string): Promise<ContainerDescription | null> =>
    this.containers.get(name) ?? null;

  create = async (plan: ContainerPlan): Promise<void> => {
    this.calls.push(`create ${plan.name} ${plan.image} ${plan.port.hostPort} ${plan.data.source}`);
    this.containers.set(plan.name, {
      running: this.createFailure === null,
      image: plan.image,
      imageId: this.images.get(plan.image) ?? '',
      version: null,
      settings: plan.settings,
      port: plan.port,
      data: plan.data,
    });
    if (this.createFailure !== null) {
      throw new RuntimeFailure(this.createFailure, 'docker: could not start the container');
    }
  };

  start = async (name: string): Promise<void> => {
    this.calls.push(`start ${name}`);
    if (this.startFailure !== null) throw new RuntimeFailure(this.startFailure, 'docker: no');
    this.setRunning(name, true);
  };

  stop = async (name: string): Promise<void> => {
    this.calls.push(`stop ${name}`);
    this.setRunning(name, false);
  };

  restart = async (name: string): Promise<void> => {
    this.calls.push(`restart ${name}`);
    this.setRunning(name, true);
  };

  remove = async (name: string): Promise<void> => {
    this.calls.push(`remove ${name}`);
    this.containers.delete(name);
  };

  rename = async (from: string, to: string): Promise<void> => {
    this.calls.push(`rename ${from} ${to}`);
    const container = this.containers.get(from);
    if (!container) throw new RuntimeFailure('other', `No such container: ${from}`);
    this.containers.delete(from);
    this.containers.set(to, container);
  };

  pull = async (image: string, onProgress?: (progress: PullProgress) => void): Promise<boolean> => {
    this.calls.push(`pull ${image}`);
    this.pullProgress.forEach((progress) => onProgress?.(progress));
    if (this.pullSucceeds && this.pulledImageId !== null) {
      this.images.set(image, this.pulledImageId);
    }
    return this.pullSucceeds;
  };

  imageId = async (image: string): Promise<string | null> => this.images.get(image) ?? null;

  recentLogs = async (): Promise<string> => this.logText;

  private setRunning(name: string, running: boolean): void {
    const container = this.containers.get(name);
    if (container) this.containers.set(name, { ...container, running });
  }
}

export class FakeRatingo implements RunningRatingo {
  readonly calls: string[] = [];
  currentPhase: RunningPhase = 'ready';
  upcomingPhases: RunningPhase[] = [];
  code: string | null = null;
  backsUp = true;
  saysWhereBackupIs = true;
  savedBackup = 'ratingo-manual-20261201-030405.dump';
  refusal: string | null = null;
  copyFailure: RuntimeFailureReason | null = null;
  outcome: RestoreOutcome = {
    status: 'applied',
    previousData: 'ratingo-before-restore-20261201-030000.dump',
  };

  phase = async (): Promise<RunningPhase> => {
    this.currentPhase = this.upcomingPhases.shift() ?? this.currentPhase;
    return this.currentPhase;
  };

  setupCode = async (): Promise<string | null> => this.code;

  handlesBackups = async (): Promise<boolean> => this.backsUp;

  saveBackupTo = async (_name: string, hostFolder: string): Promise<string> => {
    if (this.refusal !== null) throw new RefusedByRatingo(this.refusal);
    if (!this.saysWhereBackupIs) throw new BackupNotLocated();
    this.calls.push(`save backup to ${hostFolder}`);
    return this.savedBackup;
  };

  askToRestore = async (_name: string, hostFile: string): Promise<void> => {
    if (this.refusal !== null) throw new RefusedByRatingo(this.refusal);
    this.calls.push(`ask to restore ${hostFile}`);
  };

  restoreOutcomeOfThisRun = async (): Promise<RestoreOutcome> => {
    this.calls.push('read restore outcome');
    return this.outcome;
  };

  copyBackupTo = async (_name: string, backupName: string, hostFolder: string): Promise<void> => {
    if (this.copyFailure !== null) throw new RuntimeFailure(this.copyFailure, 'docker: no');
    this.calls.push(`copy ${backupName} to ${hostFolder}`);
  };
}

export class FakeTerminal implements Terminal {
  readonly results: string[] = [];
  readonly plainValues: Array<string | undefined> = [];
  readonly notes: string[] = [];
  readonly problems: string[] = [];
  readonly questions: string[] = [];
  readonly cards: Card[] = [];
  readonly waitedFor: string[] = [];
  readonly relabeledTo: string[] = [];
  readonly helpVersions: Array<string | null> = [];
  readonly standings: Array<Standing | null> = [];
  readonly welcomes: Array<string | null> = [];
  answer: string | null = null;

  result = (line: string, plainValue?: string): void => {
    this.results.push(line);
    this.plainValues.push(plainValue);
  };

  card = (card: Card, plainLine: string): void => {
    this.cards.push(card);
    this.results.push(plainLine);
  };

  help = async (text: string, heading: HelpHeading): Promise<void> => {
    this.helpVersions.push(heading.commandVersion);
    this.standings.push(await heading.standing());
    this.results.push(text);
  };

  welcome = async (commandVersion: string | null): Promise<void> => {
    this.welcomes.push(commandVersion);
  };

  text = (body: string): void => void this.results.push(body);

  note = (line: string): void => void this.notes.push(line);

  problem = (line: string): void => void this.problems.push(line);

  ask = async (question: string): Promise<string | null> => {
    this.questions.push(question);
    return this.answer;
  };

  whileWaiting = <T>(
    label: string,
    work: (relabel: (label: string) => void) => Promise<T>,
  ): Promise<T> => {
    this.waitedFor.push(label);
    return work((next) => void this.relabeledTo.push(next));
  };
}

export class FakeReleases implements CommandReleases {
  readonly calls: string[] = [];
  latest: string | null = null;
  replacement: CommandReplacement = 'replaced';

  latestVersion = async (): Promise<string | null> => {
    this.calls.push('look for a newer command');
    return this.latest;
  };

  replaceCommand = async (): Promise<CommandReplacement> => {
    this.calls.push('replace the command');
    return this.replacement;
  };
}

export class FakeInterruptions implements Interruptions {
  interrupted = false;

  checkpoint = (): void => {
    if (this.interrupted) throw new Interrupted();
  };
}

export interface TestCli extends Cli {
  runtime: FakeRuntime;
  ratingo: FakeRatingo;
  terminal: FakeTerminal;
  interruptions: FakeInterruptions;
  releases: FakeReleases;
  slept: number[];
  existingFiles: Set<string>;
  existingFolders: Set<string>;
  perform(...args: string[]): Promise<ExitCode>;
}

const MS_PER_SECOND = 1_000;

const secondsSlept = ({ slept }: Pick<TestCli, 'slept'>): number =>
  slept.reduce((total, seconds) => total + seconds, 0);

const absoluteTestPath = (parts: readonly string[]): string => {
  const joined = parts.join('/');
  return joined.startsWith('/') ? joined : `/abs/${joined}`;
};

const TEST_SHELL: Environment = {
  RATINGO_LANG: 'en',
  RATINGO_WAIT_SECONDS: '6',
  PATH: '/usr/bin:/usr/local/bin',
};

export const testCli = (options: Partial<Options> = {}, shell: Environment = {}): TestCli => {
  const environment = { ...TEST_SHELL, ...shell };
  const config = configFrom(environment);
  const cli: TestCli = {
    config,
    messages: messagesIn(config.language),
    options: { assumeYes: false, noInput: false, quiet: false, ...options },
    shell: environment,
    command: {
      path: '/usr/local/bin/ratingo',
      folder: '/usr/local/bin',
      isOnPath: (environment.PATH ?? '').split(':').includes('/usr/local/bin'),
      version: COMMAND_VERSION,
    },
    releases: new FakeReleases(),
    runtime: new FakeRuntime(),
    ratingo: new FakeRatingo(),
    terminal: new FakeTerminal(),
    slept: [],
    existingFiles: new Set(),
    existingFolders: new Set(['.']),
    files: {
      isFile: async (path) => cli.existingFiles.has(path),
      isFolder: async (path) => cli.existingFolders.has(path),
      absolute: (...parts) => absoluteTestPath(parts),
      currentFolder: () => '.',
    },
    clock: {
      now: () => new Date(NOW.getTime() + secondsSlept(cli) * MS_PER_SECOND),
      sleep: async (seconds) => void cli.slept.push(seconds),
      within: (_seconds, work) => work(),
    },
    interruptions: new FakeInterruptions(),
    perform: (...args) => runCommand(cli, { ...parseInvocation(args), options: cli.options }),
  };
  return cli;
};
