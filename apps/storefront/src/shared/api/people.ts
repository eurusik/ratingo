import type { GetQuery, components } from '@ratingo/api-contract';
import { apiDelete, apiGet, apiPut } from '@ratingo/web-core/api';
import {
  CLIENT_IP_HEADER,
  VISITOR_KIND,
  VISITOR_KIND_HEADER,
  type Visitor,
} from '@ratingo/web-core/visitor';
import { orNullWhenNotFound } from './not-found';
import { cacheOptions, type RequestCachePolicy } from './request-cache';

export type PersonPage = components['schemas']['PersonPageResponseDto'];
export type PersonCredit = components['schemas']['PersonCreditDto'];
export type CreditGroup = components['schemas']['PersonCreditGroup'];
export type PersonGroupSummary = components['schemas']['PersonGroupSummaryDto'];
export type PersonCreditsSort = components['schemas']['PersonCreditsSort'];
export type PersonCreditsPage = components['schemas']['PersonCreditsResponseDto'];
export type PersonCreditsQuery = NonNullable<GetQuery<'/api/people/{tmdbId}/credits'>>;
export type FollowedPerson = components['schemas']['FollowedPersonDto'];
export type FollowedPeoplePage = components['schemas']['PaginatedFollowedPeopleResponseDto'];
export type PersonProgress = components['schemas']['PersonProgressResponseDto'];
export type FollowedPeopleUpcoming = components['schemas']['PaginatedUpcomingTitlesResponseDto'];
export type FollowedUpcomingTitle = components['schemas']['UpcomingTitleDto'];
export type FollowPersonResult = components['schemas']['FollowPersonResponseDto'];
export type PersonFollow = components['schemas']['PersonFollowDto'];
export type KnownPeople = components['schemas']['KnownPeopleResponseDto'];
export type KnownPerson = components['schemas']['KnownPersonDto'];
type FollowPersonBody = components['schemas']['FollowPersonRequestDto'];
type UnfollowPersonResult = components['schemas']['UnfollowPersonResponseDto'];
type FollowedPersonIds = components['schemas']['FollowedPersonIdsResponseDto'];

export type NotifyGroups = CreditGroup[] | null;

const UNKNOWN_VISITOR: Visitor = { kind: VISITOR_KIND.HUMAN, clientIp: null };

interface PersonRequest {
  cache?: RequestCachePolicy;
  visitor?: Visitor;
}

interface PageQuery {
  limit: number;
  offset: number;
}

function definedParams(query: PersonCreditsQuery): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value != null) params[key] = value;
  }
  return params;
}

function visitorHeaders({ kind, clientIp }: Visitor): { headers?: Record<string, string> } {
  const headers: Record<string, string> = {};
  if (kind !== VISITOR_KIND.HUMAN) headers[VISITOR_KIND_HEADER] = kind;
  if (clientIp) headers[CLIENT_IP_HEADER] = clientIp;
  return Object.keys(headers).length > 0 ? { headers } : {};
}

function personPath(tmdbId: number): string {
  return `people/${tmdbId}`;
}

function followPath(tmdbId: number): string {
  return `me/people/${tmdbId}/follow`;
}

export const peopleApi = {
  getPerson(
    tmdbId: number,
    { cache, visitor = UNKNOWN_VISITOR }: PersonRequest = {},
  ): Promise<PersonPage> {
    return apiGet<PersonPage>(personPath(tmdbId), {
      ...cacheOptions(cache),
      ...visitorHeaders(visitor),
    });
  },

  getCredits(
    tmdbId: number,
    query: PersonCreditsQuery = {},
    cache?: RequestCachePolicy,
  ): Promise<PersonCreditsPage> {
    return apiGet<PersonCreditsPage>(`${personPath(tmdbId)}/credits`, {
      searchParams: definedParams(query),
      ...cacheOptions(cache),
    });
  },

  getKnownPeople(mediaItemId: string): Promise<KnownPeople> {
    return apiGet<KnownPeople>(`me/titles/${mediaItemId}/known-people`);
  },

  getFollow(tmdbId: number): Promise<PersonFollow | null> {
    return orNullWhenNotFound(() => apiGet<PersonFollow>(followPath(tmdbId)));
  },

  follow(tmdbId: number, notifyGroups?: NotifyGroups): Promise<FollowPersonResult> {
    const body: FollowPersonBody = notifyGroups === undefined ? {} : { notifyGroups };
    return apiPut<FollowPersonResult>(followPath(tmdbId), body);
  },

  unfollow(tmdbId: number): Promise<UnfollowPersonResult> {
    return apiDelete<UnfollowPersonResult>(followPath(tmdbId));
  },

  listFollowed(query: PageQuery): Promise<FollowedPeoplePage> {
    return apiGet<FollowedPeoplePage>('me/people', { searchParams: { ...query } });
  },

  async getFollowedIds(): Promise<number[]> {
    const result = await apiGet<FollowedPersonIds>('me/people/ids');
    return result.tmdbIds;
  },

  getProgress(tmdbId: number): Promise<PersonProgress> {
    return apiGet<PersonProgress>(`me/people/${tmdbId}/progress`);
  },

  getUpcoming(query: PageQuery): Promise<FollowedPeopleUpcoming> {
    return apiGet<FollowedPeopleUpcoming>('me/people/upcoming', { searchParams: { ...query } });
  },
} as const;
