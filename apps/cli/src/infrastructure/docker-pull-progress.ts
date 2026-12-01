import { type PullProgress } from '../application/ports';

const LAYER_LINE = /^([0-9a-f]{12}): (.+)$/;
const FINISHED_STATUSES = new Set(['Pull complete', 'Already exists']);
const NEW_LINE = '\n';

const progressOf = (layers: ReadonlyMap<string, boolean>): PullProgress => ({
  done: [...layers.values()].filter(Boolean).length,
  total: layers.size,
});

const isSame = (first: PullProgress | null, second: PullProgress): boolean =>
  first !== null && first.done === second.done && first.total === second.total;

export const pullProgressReader = (
  report: (progress: PullProgress) => void,
): ((chunk: string) => void) => {
  const layers = new Map<string, boolean>();
  let unfinishedLine = '';
  let reported: PullProgress | null = null;

  const readLine = (line: string): void => {
    const layer = LAYER_LINE.exec(line.trim());
    if (!layer) return;
    const [, id, status] = layer;
    layers.set(id, layers.get(id) === true || FINISHED_STATUSES.has(status));
  };

  return (chunk) => {
    const lines = `${unfinishedLine}${chunk}`.split(NEW_LINE);
    unfinishedLine = lines.pop() ?? '';
    lines.forEach(readLine);
    if (layers.size === 0) return;
    const progress = progressOf(layers);
    if (isSame(reported, progress)) return;
    reported = progress;
    report(progress);
  };
};
