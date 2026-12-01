import {
  type ContainerRuntime,
  type PullProgress,
  type RuntimeAvailability,
} from '../application/ports';
import { type ContainerDescription, type ContainerPlan } from '../domain/container-plan';

import { removeArguments, runArguments, stopArguments } from './docker-arguments';
import {
  describeInspected,
  type InspectedContainer,
  saysObjectIsMissing,
  saysPermissionDenied,
} from './docker-output';
import { failureOf, mustSucceed, type RunDocker } from './docker-process';
import { pullProgressReader } from './docker-pull-progress';

const SERVER_VERSION = ['version', '--format', '{{.Server.Version}}'];

const firstInspected = (output: string): InspectedContainer | null => {
  const parsed: unknown = JSON.parse(output);
  return Array.isArray(parsed) && parsed.length > 0 ? (parsed[0] as InspectedContainer) : null;
};

export class DockerCli implements ContainerRuntime {
  constructor(private readonly run: RunDocker) {}

  async availability(): Promise<RuntimeAvailability> {
    const server = await this.run(SERVER_VERSION, { abortable: true });
    if (!server.found) return 'missing';
    if (server.exitCode === 0) return 'ready';
    return saysPermissionDenied(server.stderr) ? 'no-permission' : 'not-running';
  }

  async describe(name: string): Promise<ContainerDescription | null> {
    const inspected = await this.run(['inspect', '--type', 'container', name]);
    if (inspected.exitCode !== 0) {
      if (saysObjectIsMissing(`${inspected.stderr}${inspected.stdout}`)) return null;
      throw failureOf(inspected);
    }
    const container = firstInspected(inspected.stdout);
    return container ? describeInspected(container) : null;
  }

  async create(plan: ContainerPlan): Promise<void> {
    await mustSucceed(this.run, runArguments(plan), { extraEnvironment: plan.settings });
  }

  async start(name: string): Promise<void> {
    await mustSucceed(this.run, ['start', name]);
  }

  async stop(name: string): Promise<void> {
    await mustSucceed(this.run, stopArguments('stop', name));
  }

  async restart(name: string): Promise<void> {
    await mustSucceed(this.run, stopArguments('restart', name));
  }

  async remove(name: string): Promise<void> {
    await mustSucceed(this.run, removeArguments(name));
  }

  async rename(from: string, to: string): Promise<void> {
    await mustSucceed(this.run, ['rename', from, to]);
  }

  async pull(image: string, onProgress?: (progress: PullProgress) => void): Promise<boolean> {
    const pulled = await this.run(['pull', image], {
      abortable: true,
      onOutput: onProgress && pullProgressReader(onProgress),
    });
    if (pulled.exitCode === 0) return true;
    const failure = failureOf(pulled);
    if (failure.reason === 'disk-full') throw failure;
    return false;
  }

  async imageId(image: string): Promise<string | null> {
    const inspected = await this.run(['image', 'inspect', '--format', '{{.Id}}', image]);
    return inspected.exitCode === 0 ? inspected.stdout.trim() : null;
  }

  async recentLogs(name: string, lines: number): Promise<string> {
    const finished = await this.run(['logs', '--tail', String(lines), name], { abortable: true });
    return `${finished.stdout}${finished.stderr}`.trimEnd();
  }
}
