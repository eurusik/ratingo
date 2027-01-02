import { setImmediate as nextTurn } from 'node:timers/promises';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { chunksOf } from '@/common/utils/array.utils';
import {
  BACKDROP_MATCH_SCALES,
  PICTURES_READ_AT_ONCE,
  POSTER_MATCH_SCALES,
} from '@/modules/ingestion/domain/constants/title-stills.constants';
import {
  isCopyOfAny,
  isOnPromoArt,
  type MoviePicture,
} from '@/modules/ingestion/domain/movie-stills';
import {
  type GrayPicture,
  type ReferenceShape,
  toReferenceShape,
  toSceneShape,
} from '@/modules/ingestion/domain/picture-match';
import {
  type IPictureReaderPort,
  PICTURE_READER_PORT,
  PICTURE_SHAPE,
  type PictureShape,
  type PictureToRead,
} from '@/modules/ingestion/domain/ports/picture-reader.port';
import { type CheckedStill, type TitleStill } from '@/modules/shared/contracts';
import { TmdbAdapter, type TmdbPromoArt } from '@/modules/tmdb/public';

const MATCH_SCALES = {
  [PICTURE_SHAPE.BACKDROP]: BACKDROP_MATCH_SCALES,
  [PICTURE_SHAPE.POSTER]: POSTER_MATCH_SCALES,
} as const satisfies Record<PictureShape, readonly number[]>;

@Injectable()
export class MovieStillsService {
  private readonly logger = new Logger(MovieStillsService.name);

  constructor(
    private readonly tmdbAdapter: TmdbAdapter,
    @Inject(PICTURE_READER_PORT)
    private readonly pictures: IPictureReaderPort,
  ) {}

  async fetch(tmdbId: number): Promise<CheckedStill[] | null> {
    if (!this.pictures.isAvailable()) return null;
    const { stills, promoArt } = await this.tmdbAdapter.images.getMoviePictures(tmdbId);
    if (stills.length === 0) return [];

    const candidates = await this.readCandidates(stills);
    const references = await this.readReferences(promoArt);
    const frames = await this.pickFrames(candidates, references);
    this.logger.log({
      message: 'ingestion.movie_stills.checked',
      tmdbId,
      pictures: stills.length,
      references: references.length,
      frames: frames.size,
    });
    return stills.map((still) => (frames.has(still.path) ? still : { ...still, excluded: true }));
  }

  private async pickFrames(
    candidates: readonly MoviePicture[],
    references: readonly ReferenceShape[],
  ): Promise<Set<string>> {
    const promo: MoviePicture[] = [];
    const rest: MoviePicture[] = [];
    for (const candidate of candidates) {
      (isOnPromoArt(candidate.scene, references) ? promo : rest).push(candidate);
      await nextTurn();
    }
    const frames: MoviePicture[] = [];
    for (const candidate of rest) {
      if (!isCopyOfAny(candidate, promo) && !isCopyOfAny(candidate, frames)) {
        frames.push(candidate);
      }
      await nextTurn();
    }
    return new Set(frames.map(({ path }) => path));
  }

  private readCandidates(stills: readonly TitleStill[]): Promise<MoviePicture[]> {
    return this.readAll(
      stills.map(({ path }) => ({ path, shape: PICTURE_SHAPE.BACKDROP })),
      (picture, path) => ({
        path,
        scene: toSceneShape(picture),
        reference: toReferenceShape(picture, BACKDROP_MATCH_SCALES),
      }),
    );
  }

  private readReferences({ titledBackdrops, posters }: TmdbPromoArt): Promise<ReferenceShape[]> {
    return this.readAll(
      [
        ...titledBackdrops.map((path) => ({ path, shape: PICTURE_SHAPE.BACKDROP })),
        ...posters.map((path) => ({ path, shape: PICTURE_SHAPE.POSTER })),
      ],
      (picture, _, shape) => toReferenceShape(picture, MATCH_SCALES[shape]),
    );
  }

  private async readAll<T>(
    toRead: readonly PictureToRead[],
    measure: (picture: GrayPicture, path: string, shape: PictureShape) => T,
  ): Promise<T[]> {
    const measured: T[] = [];
    for (const chunk of chunksOf(toRead, PICTURES_READ_AT_ONCE)) {
      const pictures = await Promise.all(chunk.map((item) => this.pictures.read(item)));
      pictures.forEach((picture, index) => {
        const { path, shape } = chunk[index];
        if (picture) measured.push(measure(picture, path, shape));
      });
    }
    return measured;
  }
}
