import {
  NOTIFICATION_TRIGGER,
  type NotificationPayload,
} from '../entities/user-notification.entity';

import type { PushRelease } from './push-banner';
import type { PushCandidate } from './push-candidate.entity';
import { releaseOfTitle } from './push-release.policy';
import { pushCandidate } from '@/modules/user-actions/push.testing';

const { NEW_EPISODE, NEW_SEASON, PREMIERE, RELEASE, ON_STREAMING } = NOTIFICATION_TRIGGER;
type Row = [trigger: PushCandidate['trigger'], payload: NotificationPayload];

const releaseOf = (...rows: Row[]): PushRelease =>
  releaseOfTitle(rows.map(([trigger, payload]) => pushCandidate({ trigger, payload })));

describe('releaseOfTitle', () => {
  it.each<[string, Row[], object]>([
    [
      'one episode',
      [[NEW_EPISODE, { episodeKey: 'S2E8' }]],
      { kind: 'episode', season: 2, episode: 8 },
    ],
    [
      'episodes that came in two syncs',
      [
        [NEW_EPISODE, { episodeKey: 'S2E5' }],
        [NEW_EPISODE, { episodeKey: 'S2E3' }],
      ],
      { kind: 'episodes', season: 2, first: 3, last: 5 },
    ],
    [
      'a whole season at once',
      [
        [NEW_SEASON, { seasonNumber: 2 }],
        [NEW_EPISODE, { episodeKey: 'S2E10' }],
      ],
      { kind: 'episodes', season: 2, first: 1, last: 10 },
    ],
    [
      'the first episode of a season',
      [
        [NEW_SEASON, { seasonNumber: 5 }],
        [NEW_EPISODE, { episodeKey: 'S5E1' }],
      ],
      { kind: 'season', season: 5 },
    ],
    [
      'a premiere, which wins over its episode',
      [
        [NEW_EPISODE, { episodeKey: 'S1E2' }],
        [PREMIERE, { episodeKey: 'S1E2' }],
      ],
      { kind: 'premiere_batch', last: 2 },
    ],
    ['a premiere of one episode', [[PREMIERE, { episodeKey: 'S1E1' }]], { kind: 'premiere' }],
    [
      'an unreadable episode',
      [[NEW_EPISODE, { episodeKey: 'special' }]],
      { kind: 'episode_unknown' },
    ],
    ['a season without a number', [[NEW_SEASON, {}]], { kind: 'season_unknown' }],
    [
      'a movie at home',
      [[RELEASE, { releaseKind: 'theatrical', releaseCountry: 'UA' }]],
      { kind: 'cinema' },
    ],
    [
      'a movie in the US',
      [[RELEASE, { releaseKind: 'theatrical', releaseCountry: 'US' }]],
      { kind: 'cinema_us' },
    ],
    [
      'a movie elsewhere',
      [[RELEASE, { releaseKind: 'theatrical', releaseCountry: 'FR' }]],
      { kind: 'cinema_world' },
    ],
    ['a digital release', [[ON_STREAMING, {}]], { kind: 'digital' }],
    [
      'a digital release in the US',
      [[RELEASE, { releaseKind: 'digital', releaseCountry: 'US' }]],
      { kind: 'digital_us' },
    ],
  ])('describes %s', (_case, rows, release) => {
    expect(releaseOf(...rows)).toEqual(release);
  });
});
