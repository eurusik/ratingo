import { Inject, Injectable, Logger } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { errorMessage } from '@/common/utils/error.utils';
import {
  type ITitleStillsStore,
  type StillsOwner,
  TITLE_STILLS_REPOSITORY,
} from '@/modules/catalog/public';
import { type PairedTmdbSeasons } from '@/modules/ingestion/domain/models/episode-sources.model';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  type CheckedStill,
  type NormalizedMedia,
  type TitleStill,
} from '@/modules/shared/contracts';

import { MovieStillsService } from './movie-stills.service';
import { ShowStillsService } from './show-stills.service';

@Injectable()
export class TitleStillsSyncService {
  private readonly logger = new Logger(TitleStillsSyncService.name);

  constructor(
    @Inject(TITLE_STILLS_REPOSITORY)
    private readonly titleStills: ITitleStillsStore,
    private readonly movieStills: MovieStillsService,
    private readonly showStills: ShowStillsService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async saveFetched(
    media: NormalizedMedia,
    mediaItemId: string | undefined,
    tmdbSeasons: PairedTmdbSeasons | null,
  ): Promise<void> {
    if (mediaItemId === undefined) return;
    const {
      type,
      externalIds: { tmdbId },
    } = media;
    const title = { mediaItemId, tmdbId, type };
    try {
      const stills =
        type === MediaType.MOVIE
          ? await this.checkNewMovieStills(title, media.stills)
          : await this.collectShowStills(tmdbId, tmdbSeasons);
      if (stills === null) return;
      await this.titleStills.save(title, stills, this.clock.now());
    } catch (error) {
      this.logger.warn({
        message: 'ingestion.title_stills.not_saved',
        mediaItemId,
        tmdbId,
        type,
        reason: errorMessage(error),
      });
    }
  }

  private async checkNewMovieStills(
    title: StillsOwner,
    fromTmdb: readonly TitleStill[] | undefined,
  ): Promise<CheckedStill[] | null> {
    if (fromTmdb === undefined) return null;
    const checked = await this.titleStills.findChecked(title);
    if (checked && hasAllPaths(checked, fromTmdb)) return null;
    return this.movieStills.fetch(title.tmdbId);
  }

  private async collectShowStills(
    tmdbId: number,
    tmdbSeasons: PairedTmdbSeasons | null,
  ): Promise<TitleStill[]> {
    return tmdbSeasons
      ? this.showStills.collect(tmdbId, tmdbSeasons)
      : this.showStills.fetch(tmdbId);
  }
}

function hasAllPaths(checked: readonly TitleStill[], stills: readonly TitleStill[]): boolean {
  const paths = new Set(checked.map(({ path }) => path));
  return stills.every(({ path }) => paths.has(path));
}
