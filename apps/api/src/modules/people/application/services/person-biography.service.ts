import { Inject, Injectable, Logger } from '@nestjs/common';

import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { errorMessage } from '@/common/utils/error.utils';
import {
  WIKIPEDIA_BIOGRAPHY_OUTCOME,
  WIKIPEDIA_DEFERRAL_REASON,
  type WikipediaDeferralReason,
} from '@/modules/people/domain/constants/biography.constants';
import { type PersonBiography } from '@/modules/people/domain/entities/person-biography';
import { WikiLookupDeadlineError } from '@/modules/people/domain/errors/wiki-lookup-deadline.error';
import {
  choosePersonBiography,
  hasTimeForWikipedia,
  interactiveSyncDeadlineMs,
  needsWikipediaBiography,
  type TmdbBiography,
  wikidataIdOf,
  type WikipediaBiographyOutcome,
} from '@/modules/people/domain/policies/person-biography.policy';
import {
  type IWikiBiographyPort,
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_BIOGRAPHY_PORT,
  type WikiLookupRequest,
} from '@/modules/people/domain/ports/wiki-biography.port';
import {
  type IPersonRepository,
  PERSON_REPOSITORY,
} from '@/modules/people/domain/repositories/person.repository.interface';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  PERSON_FETCH_MODE,
  type NormalizedPerson,
  type PersonFetchMode,
} from '@/modules/shared/contracts';

const WIKIPEDIA_ABSENT: WikipediaBiographyOutcome = { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.ABSENT };
const WIKIPEDIA_UNKNOWN: WikipediaBiographyOutcome = { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN };

export interface BiographySyncRequest {
  mode: PersonFetchMode;
  startedAt: Date;
}

export interface BiographyResolution {
  biography: PersonBiography;
  ukrainianBiographyDeferred: boolean;
}

interface WikipediaAttempt {
  outcome: WikipediaBiographyOutcome;
  deferred: boolean;
}

@Injectable()
export class PersonBiographyService {
  private readonly logger = new Logger(PersonBiographyService.name);

  constructor(
    @Inject(WIKI_BIOGRAPHY_PORT)
    private readonly wikipedia: IWikiBiographyPort,
    @Inject(PERSON_REPOSITORY)
    private readonly people: IPersonRepository,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async biographyOf(
    person: NormalizedPerson,
    request: BiographySyncRequest,
  ): Promise<BiographyResolution> {
    const tmdb = { biography: person.biography, biographyLanguage: person.biographyLanguage };
    if (!needsWikipediaBiography({ ...tmdb, isAdult: person.isAdult })) {
      return {
        biography: choosePersonBiography({ tmdb, wikipedia: WIKIPEDIA_ABSENT, stored: null }),
        ukrainianBiographyDeferred: false,
      };
    }
    const attempt = await this.attemptWikipedia(person, request);
    return {
      biography: await this.choose(person.tmdbId, tmdb, attempt.outcome),
      ukrainianBiographyDeferred: attempt.deferred,
    };
  }

  private async choose(
    tmdbId: number,
    tmdb: TmdbBiography,
    wikipedia: WikipediaBiographyOutcome,
  ): Promise<PersonBiography> {
    const stored =
      wikipedia.kind === WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN
        ? await this.people.findByTmdbId(tmdbId)
        : null;
    return choosePersonBiography({ tmdb, wikipedia, stored });
  }

  private async attemptWikipedia(
    person: NormalizedPerson,
    request: BiographySyncRequest,
  ): Promise<WikipediaAttempt> {
    const wikidataId = wikidataIdOf(person.externalIds);
    if (wikidataId === null) {
      return { outcome: WIKIPEDIA_UNKNOWN, deferred: false };
    }
    if (request.mode === PERSON_FETCH_MODE.BACKGROUND) {
      return this.lookUpWikipedia(person.tmdbId, wikidataId, {
        mode: request.mode,
        deadline: null,
      });
    }
    const deadlineMs = interactiveSyncDeadlineMs(request.startedAt.getTime());
    if (!hasTimeForWikipedia(deadlineMs, this.clock.now().getTime())) {
      this.logDeferred(person.tmdbId, request, WIKIPEDIA_DEFERRAL_REASON.NOT_ENOUGH_TIME);
      return { outcome: WIKIPEDIA_UNKNOWN, deferred: true };
    }
    const attempt = await this.lookUpWikipedia(person.tmdbId, wikidataId, {
      mode: request.mode,
      deadline: new Date(deadlineMs),
    });
    if (attempt.deferred) {
      this.logDeferred(person.tmdbId, request, WIKIPEDIA_DEFERRAL_REASON.RAN_OUT_OF_TIME);
    }
    return attempt;
  }

  private async lookUpWikipedia(
    tmdbId: number,
    wikidataId: string,
    request: WikiLookupRequest,
  ): Promise<WikipediaAttempt> {
    try {
      const lookup = await this.wikipedia.findUkrainianIntro(wikidataId, request);
      if (lookup.status === WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE) {
        this.logger.debug({
          message: 'people.biography.no_ukwiki_article',
          tmdbId,
          wikidataId,
          reason: lookup.reason,
        });
        return { outcome: WIKIPEDIA_ABSENT, deferred: false };
      }
      return {
        outcome: {
          kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.FOUND,
          intro: lookup.intro,
          articleUrl: lookup.articleUrl,
        },
        deferred: false,
      };
    } catch (error) {
      if (error instanceof WikiLookupDeadlineError) {
        return { outcome: WIKIPEDIA_UNKNOWN, deferred: true };
      }
      this.logger.warn({
        message: 'people.biography.wikipedia_failed',
        tmdbId,
        wikidataId,
        mode: request.mode,
        statusCode: error instanceof ExternalApiException ? error.upstreamStatus : undefined,
        reason: errorMessage(error),
      });
      return { outcome: WIKIPEDIA_UNKNOWN, deferred: false };
    }
  }

  private logDeferred(
    tmdbId: number,
    request: BiographySyncRequest,
    reason: WikipediaDeferralReason,
  ): void {
    this.logger.debug({
      message: 'people.biography.wikipedia_deferred',
      tmdbId,
      reason,
      elapsedMs: this.clock.now().getTime() - request.startedAt.getTime(),
    });
  }
}
