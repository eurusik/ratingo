import { utcDateFromDayId } from '@/common/utils/date.util';

import { FixEntityKind, FixField } from '../constants/fix.constants';
import { OverrideState } from '../constants/override.constants';
import type { EpisodeTextOverride } from '../entities/stored-override.entity';

import { divertEpisodeTexts } from './episode-text-update.policy';

const NOW = utcDateFromDayId('20261228');

const title: EpisodeTextOverride = {
  id: 'title',
  mediaItemId: 'media',
  entityKind: FixEntityKind.EPISODE,
  field: FixField.EPISODE_TITLE,
  address: { seasonNumber: 1, episodeNumber: 4 },
  anchor: { originalTitle: 'Honeydew', titleIsUnique: true, airDay: null, seasonSize: 8 },
  state: OverrideState.ACTIVE,
  value: 'Диня',
  sourceValue: 'Honeydew',
  sourceChangedAt: null,
  detachedAt: null,
  detachedReason: null,
  headSeq: 1,
};
const previous = { title: 'Диня', overview: null };

describe('divertEpisodeTexts', () => {
  it('keeps our title, remembers a new one of the source and lets the overview through', () => {
    const next = { title: 'Медова диня', overview: 'Опис' };

    expect(divertEpisodeTexts({ previous, next }, [title], NOW)).toEqual({
      next: { title: 'Диня', overview: 'Опис' },
      overrides: [{ ...title, sourceValue: 'Медова диня', sourceChangedAt: NOW }],
      sourceChangedIds: ['title'],
    });
  });

  it('writes nothing down when the source repeats itself or sends no title', () => {
    for (const sent of ['Honeydew', null]) {
      const next = { title: sent, overview: null };
      expect(divertEpisodeTexts({ previous, next }, [title], NOW)).toEqual({
        next: previous,
        overrides: [],
        sourceChangedIds: [],
      });
    }
  });

  it('does not touch the update of an episode where our title was taken back', () => {
    const released = { ...title, state: OverrideState.RELEASED, value: null };
    const next = { title: 'Медова диня', overview: null };

    expect(divertEpisodeTexts({ previous, next }, [released], NOW)).toMatchObject({
      next,
      overrides: [],
    });
  });
});
