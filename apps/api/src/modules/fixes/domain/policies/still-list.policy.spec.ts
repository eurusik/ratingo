import * as fc from 'fast-check';

import type { TitleStill } from '@/modules/shared/contracts';

import { OverrideState } from '../constants/override.constants';
import { HIDDEN_STILL, StillChangeKind } from '../constants/still.constants';
import type { StillEdit } from '../entities/still.entity';
import type { StillOverride } from '../entities/stored-override.entity';

import {
  arrangeStills,
  describeStillRevision,
  isSameHiddenList,
  listHiddenPaths,
  toNewStillOverride,
  toStillItemKey,
  toStillPath,
} from './still-list.policy';

const paths = fc.uniqueArray(fc.stringMatching(/^\/[a-z]{1,4}\.jpg$/), { maxLength: 30 });
const still = (path: string): TitleStill => ({ path, width: 1920, height: 1080, episode: null });
const edit = (path: string, isHidden: boolean): StillEdit => ({
  path,
  isHidden,
  headSeq: 2,
  changedBy: null,
});
const row = (path: string, isHidden: boolean): StillOverride => ({
  ...toNewStillOverride({ id: path, mediaItemId: 'media', path }),
  state: isHidden ? OverrideState.ACTIVE : OverrideState.RELEASED,
  value: isHidden ? HIDDEN_STILL : null,
});

describe('arrangeStills', () => {
  it('puts every still in one list and keeps the order', () => {
    fc.assert(
      fc.property(paths, fc.infiniteStream(fc.boolean()), (all, flags) => {
        const edits = all.map((path) => edit(path, flags.next().value));
        const { shown, hidden } = arrangeStills(all.map(still), edits, []);

        const isHidden = new Map(edits.map((known) => [known.path, known.isHidden]));
        expect(shown.map(({ path }) => path)).toEqual(all.filter((path) => !isHidden.get(path)));
        expect(hidden.map(({ path }) => path)).toEqual(all.filter((path) => isHidden.get(path)));
      }),
    );
  });

  it('says which change each still is on, also one that was returned', () => {
    const { shown, hidden } = arrangeStills(
      [still('/a.jpg'), still('/b.jpg'), still('/c.jpg')],
      [edit('/b.jpg', false), edit('/c.jpg', true)],
      [],
    );
    expect(shown).toMatchObject([
      { path: '/a.jpg', headSeq: 0 },
      { path: '/b.jpg', headSeq: 2 },
    ]);
    expect(hidden).toMatchObject([{ path: '/c.jpg', headSeq: 2 }]);
  });

  it('leaves out the backdrop of the page, but a hidden one can still be returned', () => {
    const { shown, hidden } = arrangeStills(
      [still('/a.jpg'), still('/b.jpg'), still('/c.jpg')],
      [edit('/c.jpg', true)],
      ['/b.jpg', '/c.jpg'],
    );
    expect(shown.map(({ path }) => path)).toEqual(['/a.jpg']);
    expect(hidden.map(({ path }) => path)).toEqual(['/c.jpg']);
  });

  it('leaves out a hidden still that TMDB no longer has', () => {
    expect(arrangeStills([still('/a.jpg')], [edit('/gone.jpg', true)], []).hidden).toEqual([]);
  });
});

describe('hidden paths', () => {
  it('come back from the keys of overrides', () => {
    fc.assert(
      fc.property(fc.string(), (path) => {
        expect(toStillPath(toStillItemKey(path))).toBe(path);
      }),
    );
  });

  it('are only of stills hidden now', () => {
    expect(listHiddenPaths([row('/a.jpg', true), row('/b.jpg', false)])).toEqual(['/a.jpg']);
  });

  it.each([
    [null, [], true],
    [['/a.jpg', '/b.jpg'], ['/b.jpg', '/a.jpg'], true],
    [null, ['/a.jpg'], false],
    [['/a.jpg'], [], false],
    [['/a.jpg'], ['/b.jpg'], false],
  ])('%p against %p: same is %p', (stored, expected, isSame) => {
    expect(isSameHiddenList(stored, expected)).toBe(isSame);
  });
});

describe('describeStillRevision', () => {
  it('tells a hidden still from a returned one', () => {
    const itemKey = toStillItemKey('/a.jpg');
    expect(describeStillRevision({ itemKey, valueAfter: HIDDEN_STILL })).toEqual({
      path: '/a.jpg',
      kind: StillChangeKind.HIDDEN,
    });
    expect(describeStillRevision({ itemKey, valueAfter: null })).toEqual({
      path: '/a.jpg',
      kind: StillChangeKind.RETURNED,
    });
  });
});
