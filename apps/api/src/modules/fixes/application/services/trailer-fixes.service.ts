import { Inject, Injectable, Logger } from '@nestjs/common';

import { CATALOG_LANGUAGES_PORT, type ICatalogLanguages } from '@/modules/catalog-policy/public';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import {
  TrailerAction,
  type TrailerActionType,
  type TrailerStatusType,
} from '@/modules/fixes/domain/constants/trailer.constants';
import type { TitleTrailers, TrailerText } from '@/modules/fixes/domain/entities/trailer.entity';
import { FixValueProblem, InvalidFixValueError } from '@/modules/fixes/domain/errors/fix.errors';
import type { TrailerChange } from '@/modules/fixes/domain/policies/trailer-change.policy';
import {
  acceptTrailerText,
  shortenVideoName,
  suggestTrailerLanguage,
} from '@/modules/fixes/domain/policies/trailer-value.policy';
import { parseYoutubeLink } from '@/modules/fixes/domain/policies/youtube-link.policy';
import {
  type FoundVideo,
  type IVideoLookupPort,
  VIDEO_LOOKUP_PORT,
} from '@/modules/fixes/domain/ports/video-lookup.port';
import {
  type ITrailerRepository,
  TRAILER_REPOSITORY,
  type SavedTrailerFix,
  type TrailerFixCommand,
} from '@/modules/fixes/domain/repositories/trailer.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { toInvalidValue } from '../errors/invalid-fix-value.exception';

import { ChangedPageService } from './changed-page.service';

export interface TrailerLookup {
  key: string;
  name: string;
  language: string | null;
  status: TrailerStatusType;
  headSeq: number;
}

export interface TrailerChoice extends TitleTrailers {
  blockedLanguages: string[];
}

export interface PublishedTrailerFix extends Pick<SavedTrailerFix, 'change'> {
  trailers: TrailerChoice;
}

export type TrailerFixRequest = Omit<TrailerFixCommand, 'now' | 'change'> &
  Partial<TrailerText> & { action: TrailerActionType };

@Injectable()
export class TrailerFixesService {
  private readonly logger = new Logger(TrailerFixesService.name);

  constructor(
    @Inject(TRAILER_REPOSITORY)
    private readonly trailers: ITrailerRepository,
    @Inject(VIDEO_LOOKUP_PORT)
    private readonly videos: IVideoLookupPort,
    @Inject(CATALOG_LANGUAGES_PORT)
    private readonly languages: ICatalogLanguages,
    private readonly changedPage: ChangedPageService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async list(mediaItemId: string): Promise<TrailerChoice> {
    const [trailers, blockedLanguages] = await Promise.all([
      this.trailers.list(mediaItemId),
      this.languages.listBlockedLanguages(),
    ]);
    return toChoice(trailers, blockedLanguages);
  }

  async lookUp(mediaItemId: string, link: string): Promise<TrailerLookup> {
    const key = refuseBadValue(() => parseYoutubeLink(link));
    const { status, text, headSeq } = await this.trailers.find(mediaItemId, key);
    if (text) return { key, ...text, status, headSeq };
    const name = shortenVideoName((await this.requireVideo(key)).name);
    return { key, name, language: suggestTrailerLanguage(name), status, headSeq };
  }

  async publish(request: TrailerFixRequest): Promise<PublishedTrailerFix> {
    const { mediaItemId, key } = request;
    const blockedLanguages = await this.languages.listBlockedLanguages();
    const { title, change, trailers } = await this.trailers.publish({
      mediaItemId,
      key,
      expectedHeadSeq: request.expectedHeadSeq,
      change: await this.acceptChange(request, blockedLanguages),
      clientKey: request.clientKey,
      actorId: request.actorId,
      now: this.clock.now(),
    });
    if (change) {
      this.logger.log({
        message: 'overrides.published',
        mediaItemId,
        changes: [{ field: change.field, overrideId: change.overrideId, seq: change.seq }],
        trailer: { key, action: request.action },
      });
      await this.changedPage.refresh(title);
    }
    return { change, trailers: toChoice(trailers, blockedLanguages) };
  }

  private async acceptChange(
    { action, key, name, language }: TrailerFixRequest,
    blockedLanguages: readonly string[],
  ): Promise<TrailerChange> {
    if (action === TrailerAction.HIDE || action === TrailerAction.SHOW) return { action };
    const text = refuseBadValue(() => acceptTrailerText({ name, language }, blockedLanguages));
    if (action === TrailerAction.ADD) await this.requireVideo(key);
    return { action, text };
  }

  private async requireVideo(key: string): Promise<FoundVideo> {
    const video = await this.videos.findVideo(key);
    if (!video) throw toInvalidValue(FixField.MEDIA_VIDEOS, FixValueProblem.VIDEO_UNAVAILABLE);
    return video;
  }
}

function toChoice(trailers: TitleTrailers, blockedLanguages: readonly string[]): TrailerChoice {
  return { ...trailers, blockedLanguages: [...blockedLanguages] };
}

function refuseBadValue<Value>(accept: () => Value): Value {
  try {
    return accept();
  } catch (error) {
    if (error instanceof InvalidFixValueError) throw toInvalidValue(error.field, error.problem);
    throw error;
  }
}
