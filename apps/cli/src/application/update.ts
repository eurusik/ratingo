import {
  type ContainerDescription,
  imageToFollow,
  planReplacement,
  previousNameOf,
} from '../domain/container-plan';
import { EXIT, type ExitCode } from '../domain/exit-code';
import { isUp } from '../domain/install';

import { pullShowingProgress } from './download-image';
import { explainRuntimeFailure } from './explain-failure';
import { putPreviousBack } from './interrupted-update';
import { type Cli, Interrupted, RuntimeFailure } from './ports';
import { findContainer, NOT_INSTALLED, waitUntilSettled } from './read-install';
import { reportInstall } from './report-install';

type UpdateDeps = Pick<
  Cli,
  'runtime' | 'ratingo' | 'config' | 'terminal' | 'messages' | 'clock' | 'interruptions'
>;

type Fetched = { status: 'newer'; imageId: string } | { status: 'same' | 'unreachable' | 'absent' };

const fetchNewest = async (
  deps: UpdateDeps,
  image: string,
  runningImageId: string,
): Promise<Fetched> => {
  const { runtime, messages } = deps;
  const pulled = await pullShowingProgress(deps, image, {
    checking: messages.checkingForUpdate,
    downloading: messages.downloadingUpdate,
  });
  const newest = await runtime.imageId(image);
  if (newest === null) return { status: 'absent' };
  if (newest !== runningImageId) return { status: 'newer', imageId: newest };
  return { status: pulled ? 'same' : 'unreachable' };
};

const swapContainers = async (
  { runtime, config, interruptions }: UpdateDeps,
  existing: ContainerDescription,
): Promise<void> => {
  const name = config.containerName;
  if (existing.running) await runtime.stop(name);
  interruptions.checkpoint();
  await runtime.rename(name, previousNameOf(name));
  await runtime.create(planReplacement(config, existing));
};

const removeParked = async ({ runtime, config }: UpdateDeps): Promise<void> => {
  try {
    await runtime.remove(previousNameOf(config.containerName));
  } catch (error) {
    if (!(error instanceof RuntimeFailure)) throw error;
  }
};

const replaceContainer = async (
  deps: UpdateDeps,
  existing: ContainerDescription,
): Promise<boolean> => {
  const { runtime, config, terminal, messages } = deps;
  try {
    await terminal.whileWaiting(messages.updating, () => swapContainers(deps, existing));
  } catch (error) {
    if (!(error instanceof RuntimeFailure) && !(error instanceof Interrupted)) throw error;
    await putPreviousBack(deps, existing.running);
    if (error instanceof Interrupted) throw error;
    explainRuntimeFailure(deps, error, {
      port: planReplacement(config, existing).port,
      canBeChosen: false,
    });
    terminal.problem(messages.updateRolledBack);
    return false;
  }
  await removeParked(deps);
  return true;
};

export const update = async (deps: UpdateDeps): Promise<ExitCode> => {
  const { config, terminal, messages, interruptions } = deps;
  const container = await findContainer(deps);
  if (container === null) return reportInstall(deps, NOT_INSTALLED);
  if (container.data === null) {
    terminal.problem(messages.updateNeedsDataFolder);
    return EXIT.FAILED;
  }

  const fetched = await fetchNewest(deps, imageToFollow(config, container), container.imageId);
  interruptions.checkpoint();
  if (fetched.status === 'same') {
    terminal.result(messages.upToDate);
    return EXIT.DONE;
  }
  if (fetched.status !== 'newer') {
    terminal.problem(fetched.status === 'absent' ? messages.cannotDownload : messages.offline);
    return EXIT.FAILED;
  }

  if (!(await replaceContainer(deps, container))) return EXIT.FAILED;
  const after = await waitUntilSettled(deps);
  if (!isUp(after.state)) {
    terminal.problem(messages.updateNotReady);
    return EXIT.NOT_READY;
  }
  terminal.note(messages.updated);
  return reportInstall(deps, after);
};
