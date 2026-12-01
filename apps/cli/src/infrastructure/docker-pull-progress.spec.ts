import * as fc from 'fast-check';

import { type PullProgress } from '../application/ports';

import { pullProgressReader } from './docker-pull-progress';

const UPDATE_PULL = [
  'latest: Pulling from eurusik/ratingo',
  'a12bd3844df3: Already exists',
  'b34cd5866e04: Pulling fs layer',
  'c56ef7a88f15: Pulling fs layer',
  'b34cd5866e04: Waiting',
  'b34cd5866e04: Verifying Checksum',
  'b34cd5866e04: Download complete',
  'b34cd5866e04: Pull complete',
  'c56ef7a88f15: Download complete',
  'c56ef7a88f15: Pull complete',
  'Digest: sha256:3c6ae8008e2c2eedd141725c30b20d9c36b026eb796688f88205845ef17aa213',
  'Status: Downloaded newer image for ghcr.io/eurusik/ratingo:latest',
  'ghcr.io/eurusik/ratingo:latest',
  '',
].join('\n');

const UP_TO_DATE_PULL = [
  'latest: Pulling from eurusik/ratingo',
  'Digest: sha256:3c6ae8008e2c2eedd141725c30b20d9c36b026eb796688f88205845ef17aa213',
  'Status: Image is up to date for ghcr.io/eurusik/ratingo:latest',
  '',
].join('\n');

const readAll = (chunks: readonly string[]): PullProgress[] => {
  const reports: PullProgress[] = [];
  const read = pullProgressReader((progress) => void reports.push(progress));
  chunks.forEach(read);
  return reports;
};

const cutAt = (text: string, cuts: readonly number[]): string[] => {
  const points = [...new Set([0, ...cuts, text.length])].sort((a, b) => a - b);
  return points.slice(1).map((end, index) => text.slice(points[index], end));
};

describe('pullProgressReader', () => {
  it('counts the parts of the image that are already here or finished', () => {
    expect(readAll([UPDATE_PULL])).toEqual([{ done: 3, total: 3 }]);
  });

  it('reports each change once, line by line', () => {
    expect(readAll(UPDATE_PULL.split(/(?<=\n)/))).toEqual([
      { done: 1, total: 1 },
      { done: 1, total: 2 },
      { done: 1, total: 3 },
      { done: 2, total: 3 },
      { done: 3, total: 3 },
    ]);
  });

  it('says nothing when there was nothing to download', () => {
    expect(readAll([UP_TO_DATE_PULL])).toEqual([]);
  });

  it('waits for the end of a line before reading it', () => {
    expect(readAll(['b34cd5866e04: Pull', ' complete\n'])).toEqual([{ done: 1, total: 1 }]);
  });

  it('ends with the same count however the output is cut into pieces', () => {
    fc.assert(
      fc.property(fc.array(fc.nat({ max: UPDATE_PULL.length })), (cuts) => {
        const reports = readAll(cutAt(UPDATE_PULL, cuts));
        expect(reports.at(-1)).toEqual({ done: 3, total: 3 });
        reports.forEach(({ done, total }) => expect(done).toBeLessThanOrEqual(total));
      }),
    );
  });
});
