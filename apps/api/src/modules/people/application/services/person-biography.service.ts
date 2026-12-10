import { Inject, Injectable, Logger } from '@nestjs/common';

import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { errorMessage } from '@/common/utils/error.utils';
import { WIKIPEDIA_BIOGRAPHY_OUTCOME } from '@/modules/people/domain/constants/biography.constants';
import { type PersonBiography } from '@/modules/people/domain/entities/person-biography';
import {
  choosePersonBiography,
  needsWikipediaBiography,
  wikidataIdOf,
  type WikipediaBiographyOutcome,
} from '@/modules/people/domain/policies/person-biography.policy';
import {
  type IWikiBiographyPort,
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_BIOGRAPHY_PORT,
} from '@/modules/people/domain/ports/wiki-biography.port';
import {
  type IPersonRepository,
  PERSON_REPOSITORY,
} from '@/modules/people/domain/repositories/person.repository.interface';
import { type NormalizedPerson, type PersonFetchMode } from '@/modules/shared/contracts';

const WIKIPEDIA_ABSENT: WikipediaBiographyOutcome = { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.ABSENT };
const WIKIPEDIA_UNKNOWN: WikipediaBiographyOutcome = { kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN };

@Injectable()
export class PersonBiographyService {
  private readonly logger = new Logger(PersonBiographyService.name);

  constructor(
    @Inject(WIKI_BIOGRAPHY_PORT)
    private readonly wikipedia: IWikiBiographyPort,
    @Inject(PERSON_REPOSITORY)
    private readonly people: IPersonRepository,
  ) {}

  async biographyOf(person: NormalizedPerson, mode: PersonFetchMode): Promise<PersonBiography> {
    const tmdb = { biography: person.biography, biographyLanguage: person.biographyLanguage };
    if (!needsWikipediaBiography({ ...tmdb, isAdult: person.isAdult })) {
      return choosePersonBiography({ tmdb, wikipedia: WIKIPEDIA_ABSENT, stored: null });
    }
    const wikipedia = await this.wikipediaOutcomeOf(person, mode);
    const stored =
      wikipedia.kind === WIKIPEDIA_BIOGRAPHY_OUTCOME.UNKNOWN
        ? await this.people.findByTmdbId(person.tmdbId)
        : null;
    return choosePersonBiography({ tmdb, wikipedia, stored });
  }

  private wikipediaOutcomeOf(
    person: NormalizedPerson,
    mode: PersonFetchMode,
  ): Promise<WikipediaBiographyOutcome> {
    const wikidataId = wikidataIdOf(person.externalIds);
    return wikidataId === null
      ? Promise.resolve(WIKIPEDIA_UNKNOWN)
      : this.lookUpWikipedia(person.tmdbId, wikidataId, mode);
  }

  private async lookUpWikipedia(
    tmdbId: number,
    wikidataId: string,
    mode: PersonFetchMode,
  ): Promise<WikipediaBiographyOutcome> {
    try {
      const lookup = await this.wikipedia.findUkrainianIntro(wikidataId, mode);
      if (lookup.status === WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE) {
        this.logger.debug({
          message: 'people.biography.no_ukwiki_article',
          tmdbId,
          wikidataId,
          reason: lookup.reason,
        });
        return WIKIPEDIA_ABSENT;
      }
      return {
        kind: WIKIPEDIA_BIOGRAPHY_OUTCOME.FOUND,
        intro: lookup.intro,
        articleUrl: lookup.articleUrl,
      };
    } catch (error) {
      this.logger.warn({
        message: 'people.biography.wikipedia_failed',
        tmdbId,
        wikidataId,
        mode,
        statusCode: error instanceof ExternalApiException ? error.upstreamStatus : undefined,
        reason: errorMessage(error),
      });
      return WIKIPEDIA_UNKNOWN;
    }
  }
}
