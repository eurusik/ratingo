import type { components } from '@ratingo/api-contract';
import { apiDelete, apiGet, apiPost } from '@ratingo/web-core/api';

export type FixContext = components['schemas']['FixContextDto'];
export type FixableText = components['schemas']['FixableTextDto'];
export type FixField = components['schemas']['FixField'];
export type FixReason = components['schemas']['FixReason'];
export type DirectFixRequest = components['schemas']['DirectFixRequestDto'];
export type SavedFix = components['schemas']['SavedChangeDto'];
export type Revision = components['schemas']['RevisionDto'];
export type RevisionActor = components['schemas']['RevisionActorDto'];
export type RevisionDetails = components['schemas']['RevisionDetailsDto'];
export type RevisionPage = components['schemas']['RevisionListDto'];
export type RevisionReason = components['schemas']['RevisionReasonDto'];
export type TeamMember = components['schemas']['TeamMemberDto'];
export type Team = components['schemas']['TeamDto'];
export type RevisionFilter = 'all' | 'reverted';

type DirectFixResult = components['schemas']['DirectFixResponseDto'];
type RevertRequest = components['schemas']['RevertRequestDto'];

const REVISIONS_PAGE_SIZE = 20;

interface FixContextQuery {
  mediaItemId: string;
  episode?: { seasonNumber: number; episodeNumber: number };
}

interface RevisionsQuery {
  filter: RevisionFilter;
  search?: string;
  cursor?: string;
}

export const moderationApi = {
  getFixContext(
    { mediaItemId, episode }: FixContextQuery,
    signal?: AbortSignal,
  ): Promise<FixContext> {
    return apiGet<FixContext>('moderation/fix-context', {
      searchParams: { mediaItemId, ...episode },
      signal,
    });
  },

  publish(request: DirectFixRequest): Promise<DirectFixResult> {
    return apiPost<DirectFixResult>('moderation/direct-fixes', request);
  },

  listRevisions(
    { filter, search, cursor }: RevisionsQuery,
    signal?: AbortSignal,
  ): Promise<RevisionPage> {
    return apiGet<RevisionPage>('moderation/revisions', {
      searchParams: {
        filter,
        limit: REVISIONS_PAGE_SIZE,
        ...(search ? { search } : {}),
        ...(cursor ? { cursor } : {}),
      },
      signal,
    });
  },

  getRevision(revisionId: string, signal?: AbortSignal): Promise<RevisionDetails> {
    return apiGet<RevisionDetails>(`moderation/revisions/${encodeURIComponent(revisionId)}`, {
      signal,
    });
  },

  revert(revisionId: string, request: RevertRequest): Promise<SavedFix> {
    return apiPost<SavedFix>(
      `moderation/revisions/${encodeURIComponent(revisionId)}/revert`,
      request,
    );
  },

  getTeam(signal?: AbortSignal): Promise<Team> {
    return apiGet<Team>('moderation/team', { signal });
  },

  addModerator(username: string): Promise<Team> {
    return apiPost<Team>('moderation/team/moderators', { username });
  },

  removeModerator(userId: string): Promise<void> {
    return apiDelete(`moderation/team/moderators/${encodeURIComponent(userId)}`);
  },
} as const;
