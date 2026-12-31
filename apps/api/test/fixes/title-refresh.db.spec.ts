import { Logger } from '@nestjs/common';

import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import { OverrideState } from '@/modules/fixes/domain/constants/override.constants';

import { at, FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const OURS = 'Маркус їде до Копенгагена вчитися.';
const EPISODES = [1, 2, 3, 4].map((number) => sent(number, `Title ${number}`));
const SEASON_TWO = [5, 6].map((number) => ({
  ...sent(number, `Title ${number}`),
  number: number - 4,
}));

describeWithDatabase('a refresh asked by a moderator on a migrated database', () => {
  let fixes: FixesDatabase;

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
  });

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  it('keeps aired episodes and our texts on them when the source lists fewer', async () => {
    await fixes.startShow({ 1: EPISODES, 2: SEASON_TWO });
    await fixes.publish(FixField.EPISODE_OVERVIEW, OURS, at(4));

    await fixes.refresh({ 1: EPISODES.slice(0, 2) }, { title: 'New title' });

    await expect(fixes.places()).resolves.toEqual(['1:1', '1:2', '1:3', '1:4', '2:1', '2:2']);
    await expect(fixes.episode(at(4))).resolves.toMatchObject({ overview: OURS });
    await expect(fixes.override(OURS)).resolves.toMatchObject({ state: OverrideState.ACTIVE });
    await expect(fixes.title()).resolves.toMatchObject({ title: 'New title' });
    await expect(fixes.totals()).resolves.toMatchObject({ seasons: 2 });
  });

  it('still removes them when the schedule syncs the same list', async () => {
    await fixes.startShow({ 1: EPISODES, 2: SEASON_TWO });

    await fixes.sync({ 1: EPISODES.slice(0, 2) });

    await expect(fixes.places()).resolves.toEqual(['1:1', '1:2']);
    await expect(fixes.totals()).resolves.toMatchObject({ seasons: 1 });
  });

  it('adds new episodes and drops a planned one that the source took back', async () => {
    const planned = sent(5, null, { day: '2027-05-05' });
    await fixes.startShow({ 1: [...EPISODES.slice(0, 2), planned] });

    await fixes.refresh({ 1: EPISODES });

    await expect(fixes.places()).resolves.toEqual(['1:1', '1:2', '1:3', '1:4']);
  });

  it('moves episodes to their new season without leaving doubles', async () => {
    await fixes.startShow({ 1: EPISODES });
    const second = [3, 4].map((number) => ({
      ...sent(number, `Title ${number}`),
      number: number - 2,
    }));

    await fixes.refresh(
      { 1: EPISODES.slice(0, 2), 2: second },
      {},
      [3, 4].map((number) => ({
        from: { seasonNumber: 1, number },
        to: { seasonNumber: 2, number: number - 2 },
        airDate: new Date(`2026-01-0${number}T00:00:00Z`),
      })),
    );

    await expect(fixes.places()).resolves.toEqual(['1:1', '1:2', '2:1', '2:2']);
  });
});
