import { type Cli, type PullProgress } from './ports';

type DownloadDeps = Pick<Cli, 'runtime' | 'terminal'>;

interface DownloadLabels {
  checking: string;
  downloading: string;
}

const withProgress = (label: string, { done, total }: PullProgress): string =>
  `${label} · ${done}/${total}`;

export const pullShowingProgress = (
  { runtime, terminal }: DownloadDeps,
  image: string,
  { checking, downloading }: DownloadLabels,
): Promise<boolean> =>
  terminal.whileWaiting(checking, (relabel) =>
    runtime.pull(image, (progress) => relabel(withProgress(downloading, progress))),
  );
