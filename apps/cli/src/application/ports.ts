import { type CliConfig, type Environment } from '../domain/config';
import { type ContainerDescription, type ContainerPlan } from '../domain/container-plan';
import { type RestoreOutcome, type RunningPhase } from '../domain/install';
import { type Options } from '../domain/invocation';

import { type Messages } from './messages';

export type RuntimeFailureReason = 'port-busy' | 'disk-full' | 'other';

export class RuntimeFailure extends Error {
  constructor(
    readonly reason: RuntimeFailureReason,
    readonly detail: string,
  ) {
    super(detail);
    this.name = 'RuntimeFailure';
  }
}

export class RefusedByRatingo extends Error {
  constructor(explanation: string) {
    super(explanation);
    this.name = 'RefusedByRatingo';
  }
}

export class BackupNotLocated extends Error {
  constructor() {
    super('Ratingo did not say where it saved the backup');
    this.name = 'BackupNotLocated';
  }
}

export class Interrupted extends Error {
  constructor() {
    super('interrupted');
    this.name = 'Interrupted';
  }
}

export type RuntimeAvailability = 'ready' | 'missing' | 'not-running' | 'no-permission';

export interface PullProgress {
  done: number;
  total: number;
}

export interface ContainerRuntime {
  availability(): Promise<RuntimeAvailability>;
  describe(name: string): Promise<ContainerDescription | null>;
  create(plan: ContainerPlan): Promise<void>;
  start(name: string): Promise<void>;
  stop(name: string): Promise<void>;
  restart(name: string): Promise<void>;
  remove(name: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  pull(image: string, onProgress?: (progress: PullProgress) => void): Promise<boolean>;
  imageId(image: string): Promise<string | null>;
  recentLogs(name: string, lines: number): Promise<string>;
}

export interface RunningRatingo {
  phase(name: string): Promise<RunningPhase>;
  setupCode(name: string): Promise<string | null>;
  handlesBackups(name: string): Promise<boolean>;
  saveBackupTo(name: string, hostFolder: string): Promise<string>;
  askToRestore(name: string, hostFile: string): Promise<void>;
  restoreOutcomeOfThisRun(name: string): Promise<RestoreOutcome>;
  copyBackupTo(name: string, backupName: string, hostFolder: string): Promise<void>;
}

export type Tone = 'good' | 'attention' | 'quiet';

export interface Card {
  badge: { text: string; tone: Tone };
  rows: ReadonlyArray<readonly [label: string, value: string]>;
}

export interface Standing {
  tone: Tone;
  label: string;
  pointer: string;
}

export interface HelpHeading {
  commandVersion: string | null;
  standing(): Promise<Standing | null>;
}

export interface Terminal {
  result(line: string, plainValue?: string): void;
  card(card: Card, plainLine: string): void;
  help(text: string, heading: HelpHeading): Promise<void>;
  welcome(commandVersion: string | null): Promise<void>;
  text(body: string): void;
  note(line: string): void;
  problem(line: string): void;
  ask(question: string): Promise<string | null>;
  whileWaiting<T>(
    label: string,
    work: (relabel: (label: string) => void) => Promise<T>,
  ): Promise<T>;
}

export interface HostFiles {
  isFile(path: string): Promise<boolean>;
  isFolder(path: string): Promise<boolean>;
  absolute(...parts: string[]): string;
  currentFolder(): string;
}

export interface InstalledCommand {
  path: string;
  folder: string;
  isOnPath: boolean;
  version: string | null;
}

export type CommandReplacement = 'replaced' | 'not-permitted' | 'failed';

export interface CommandReleases {
  latestVersion(): Promise<string | null>;
  replaceCommand(): Promise<CommandReplacement>;
}

export interface Clock {
  now(): Date;
  sleep(seconds: number): Promise<void>;
  within<T>(seconds: number, work: () => Promise<T>): Promise<T | null>;
}

export interface Interruptions {
  readonly interrupted: boolean;
  checkpoint(): void;
}

export interface Cli {
  config: CliConfig;
  messages: Messages;
  options: Options;
  shell: Environment;
  command: InstalledCommand;
  releases: CommandReleases;
  runtime: ContainerRuntime;
  ratingo: RunningRatingo;
  terminal: Terminal;
  files: HostFiles;
  clock: Clock;
  interruptions: Interruptions;
}
