import {
  UserMediaRatingChangedEvent,
  UserMediaRatingsImportedEvent,
} from '@/modules/user-media/public';

import type { CommunityRatingService } from '../services/community-rating.service';

import { CommunityRatingChangedListener } from './community-rating-changed.listener';

describe('CommunityRatingChangedListener', () => {
  let recalculate: jest.Mock;
  let listener: CommunityRatingChangedListener;

  beforeEach(() => {
    recalculate = jest.fn().mockResolvedValue(undefined);
    listener = new CommunityRatingChangedListener({
      recalculate,
    } as unknown as CommunityRatingService);
  });

  it.each([85, null])('recalculates the title after its rating becomes %s', async (rating) => {
    await listener.handleRatingChanged(
      new UserMediaRatingChangedEvent('user-1', 'media-1', rating),
    );

    expect(recalculate).toHaveBeenCalledWith(['media-1']);
  });

  it('recalculates every imported title', async () => {
    await listener.handleRatingsImported(new UserMediaRatingsImportedEvent(['media-1', 'media-2']));

    expect(recalculate).toHaveBeenCalledWith(['media-1', 'media-2']);
  });

  it.each([new Error('DB connection failed'), 'string error'])(
    'keeps a failed recalculation away from the caller',
    async (failure) => {
      recalculate.mockRejectedValue(failure);

      await expect(
        listener.handleRatingsImported(new UserMediaRatingsImportedEvent(['media-1'])),
      ).resolves.toBeUndefined();
    },
  );
});
