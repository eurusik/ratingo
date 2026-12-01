import {
  type DockerCallOptions,
  type Finished,
  type RunDocker,
} from '../infrastructure/docker-process';

export interface DockerCall {
  line: string;
  options: DockerCallOptions;
}

export interface ScriptedDocker {
  run: RunDocker;
  calls: DockerCall[];
  lines(): string[];
}

type Answer = (line: string) => Partial<Finished> | undefined;

export const scriptedDocker = (answer: Answer = () => undefined): ScriptedDocker => {
  const calls: DockerCall[] = [];
  return {
    calls,
    lines: () => calls.map(({ line }) => line),
    run: async (args, options = {}) => {
      const line = args.join(' ');
      calls.push({ line, options });
      return { found: true, exitCode: 0, stdout: '', stderr: '', ...answer(line) };
    },
  };
};

export const failing = (stderr: string): Partial<Finished> => ({ exitCode: 1, stderr });
