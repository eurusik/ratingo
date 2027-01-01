import type { components } from '@ratingo/api-contract';
import { apiDelete, apiGet, apiPost, apiUpload, type UploadOptions } from '@ratingo/web-core/api';

export type FixContext = components['schemas']['FixContextDto'];
export type FixableText = components['schemas']['FixableTextDto'];
export type FixableFact = components['schemas']['FixableFactDto'];
export type FixField = components['schemas']['FixField'];
export type FixablePicture = components['schemas']['FixablePictureDto'];
export type PictureFixField = components['schemas']['PictureFixField'];
export type TitleImage = components['schemas']['TitleImageDto'];
export type TitleImages = components['schemas']['TitleImagesDto'];
export type UploadedImage = components['schemas']['UploadedImageDto'];
export type ImageUrls = components['schemas']['ImageDto'];
export type ImageKind = components['schemas']['ImageKind'];
export type ModeratedTrailer = components['schemas']['ModeratedTrailerDto'];
export type TitleTrailers = components['schemas']['TitleTrailersDto'];
export type ModeratedStill = components['schemas']['ModeratedStillDto'];
export type ModeratedStills = components['schemas']['ModeratedStillsDto'];
export type StillFixRequest = components['schemas']['StillFixRequestDto'];
export type StillFixResult = components['schemas']['StillFixResponseDto'];
export type RevisionStill = components['schemas']['RevisionStillDto'];
export type TrailerLookup = components['schemas']['TrailerLookupDto'];
export type TrailerFixRequest = components['schemas']['TrailerFixRequestDto'];
export type TrailerFixResult = components['schemas']['TrailerFixResponseDto'];
export type TextFixField = Exclude<components['schemas']['TextFixField'], 'media.tagline'>;
export type DetailFixField = Exclude<
  components['schemas']['TextFixField'] | components['schemas']['FactFixField'],
  TextFixField
>;
export type FixReason = components['schemas']['FixReason'];
export type DirectFixRequest = components['schemas']['DirectFixRequestDto'];
export type SavedFix = components['schemas']['SavedChangeDto'];
export type Revision = components['schemas']['RevisionDto'];
export type RevisionActor = components['schemas']['RevisionActorDto'];
export type RevisionDetails = components['schemas']['RevisionDetailsDto'];
export type RevisionPicture = components['schemas']['RevisionPictureDto'];
export type RevisionTrailer = components['schemas']['RevisionTrailerDto'];
export type TrailerChangeKind = components['schemas']['TrailerChangeKind'];
export type LoggedTrailer = components['schemas']['LoggedTrailerDto'];
export type RevisionPage = components['schemas']['RevisionListDto'];
export type RevisionReason = components['schemas']['RevisionReasonDto'];
export type TeamMember = components['schemas']['TeamMemberDto'];
export type TeamCandidate = components['schemas']['TeamCandidateDto'];
export type TeamCandidates = components['schemas']['TeamCandidatesDto'];
export type RoleEvent = components['schemas']['RoleEventDto'];
export type RoleHistory = components['schemas']['RoleHistoryDto'];
export type Team = components['schemas']['TeamDto'];
export type TitleRefresh = components['schemas']['TitleRefreshDto'];
export type TitleRefreshStatus = components['schemas']['TitleRefreshStatus'];
export type RevisionFilter = 'all' | 'reverted';

type DirectFixResult = components['schemas']['DirectFixResponseDto'];
type RevertRequest = components['schemas']['RevertRequestDto'];

export const MODERATION_QUERY_KEY = ['moderation'] as const;

const REVISIONS_PAGE_SIZE = 20;

interface FixContextQuery {
  mediaItemId: string;
  episode?: { seasonNumber: number; episodeNumber: number };
}

interface ImageUpload {
  mediaItemId: string;
  kind: ImageKind;
  file: File;
}

interface RevisionsQuery {
  filter: RevisionFilter;
  mediaItemId?: string;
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

  getTitleImages(mediaItemId: string, kind: ImageKind, signal?: AbortSignal): Promise<TitleImages> {
    return apiGet<TitleImages>(`moderation/titles/${encodeURIComponent(mediaItemId)}/images`, {
      searchParams: { kind },
      signal,
    });
  },

  uploadImage(
    { mediaItemId, kind, file }: ImageUpload,
    options: UploadOptions,
  ): Promise<UploadedImage> {
    const title = encodeURIComponent(mediaItemId);
    return apiUpload<UploadedImage>(
      `moderation/titles/${title}/images?kind=${kind}`,
      file,
      options,
    );
  },

  publish(request: DirectFixRequest): Promise<DirectFixResult> {
    return apiPost<DirectFixResult>('moderation/direct-fixes', request);
  },

  startTitleRefresh(mediaItemId: string): Promise<TitleRefresh> {
    return apiPost<TitleRefresh>(`moderation/titles/${encodeURIComponent(mediaItemId)}/refresh`);
  },

  getTitleRefresh(refreshId: string): Promise<TitleRefresh> {
    return apiGet<TitleRefresh>(`moderation/title-refreshes/${encodeURIComponent(refreshId)}`);
  },

  getTitleTrailers(mediaItemId: string, signal?: AbortSignal): Promise<TitleTrailers> {
    return apiGet<TitleTrailers>(`moderation/titles/${encodeURIComponent(mediaItemId)}/trailers`, {
      signal,
    });
  },

  lookUpTrailer(mediaItemId: string, url: string, signal?: AbortSignal): Promise<TrailerLookup> {
    return apiPost<TrailerLookup>('moderation/trailer-lookups', { mediaItemId, url }, { signal });
  },

  publishTrailer(request: TrailerFixRequest): Promise<TrailerFixResult> {
    return apiPost<TrailerFixResult>('moderation/trailer-fixes', request);
  },

  getModeratedStills(mediaItemId: string, signal?: AbortSignal): Promise<ModeratedStills> {
    return apiGet<ModeratedStills>(`moderation/titles/${encodeURIComponent(mediaItemId)}/stills`, {
      signal,
    });
  },

  publishStill(request: StillFixRequest): Promise<StillFixResult> {
    return apiPost<StillFixResult>('moderation/still-fixes', request);
  },

  listRevisions(
    { filter, mediaItemId, search, cursor }: RevisionsQuery,
    signal?: AbortSignal,
  ): Promise<RevisionPage> {
    return apiGet<RevisionPage>('moderation/revisions', {
      searchParams: {
        filter,
        limit: REVISIONS_PAGE_SIZE,
        ...(mediaItemId ? { mediaItemId } : {}),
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

  findCandidates(name: string, signal?: AbortSignal): Promise<TeamCandidates> {
    return apiGet<TeamCandidates>('moderation/team/candidates', { searchParams: { name }, signal });
  },

  getRoleHistory(signal?: AbortSignal): Promise<RoleHistory> {
    return apiGet<RoleHistory>('moderation/team/history', { signal });
  },

  addModerator(userId: string): Promise<Team> {
    return apiPost<Team>('moderation/team/moderators', { userId });
  },

  removeModerator(userId: string): Promise<void> {
    return apiDelete(`moderation/team/moderators/${encodeURIComponent(userId)}`);
  },

  markWelcomeSeen(): Promise<void> {
    return apiPost<void>('moderation/welcome/seen');
  },
} as const;
