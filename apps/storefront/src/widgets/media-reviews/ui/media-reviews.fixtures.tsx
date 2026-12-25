import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { useAuth } from '@ratingo/web-core/auth';
import { reviewsApi, usersApi, type Review, type ReviewPage, type UserCard } from '@/shared/api';
import { useAuthRequest } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { MediaReviews } from './media-reviews';

export const DUNE = {
  mediaItemId: 'dune-id',
  type: 'movie' as const,
  slug: 'dune-2',
  title: 'Дюна',
};

export const NO_REACTIONS = { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 0, think: 0 };

export const hearted = (heart: number): Partial<Review> => ({
  reactions: { ...NO_REACTIONS, heart },
  reactorsCount: heart,
  myReactions: ['heart'],
});

export const FINALE_SPOILER: Partial<Review> = {
  hasSpoiler: true,
  spoiler: { kind: 'finished', season: null, episode: null },
};

export function reviewBy(username: string, extra: Partial<Review> = {}): Review {
  return {
    id: `${username}-review`,
    mediaItemId: DUNE.mediaItemId,
    content: `Відгук від ${username}`,
    rating: 90,
    hasSpoiler: false,
    likesCount: 4,
    dislikesCount: 0,
    repliesCount: 0,
    reactions: { ...NO_REACTIONS, heart: 4 },
    reactorsCount: 4,
    myReactions: [],
    threadMuted: false,
    authorProgress: null,
    spoiler: null,
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    author: {
      id: `${username}-id`,
      username,
      avatarUrl: null,
      showRatings: true,
      isProfilePublic: true,
    },
    currentUserVote: null,
    ...extra,
  };
}

export function signIn(userId: string | null) {
  jest.mocked(useAuth).mockReturnValue({
    isAuthenticated: userId !== null,
    isLoading: false,
    user: userId ? { id: userId } : null,
  } as ReturnType<typeof useAuth>);
}

function AuthRequestProbe() {
  return useAuthRequest() ? <p>auth requested</p> : null;
}

export function renderReviews(initialPage: ReviewPage | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <MediaReviews
          media={DUNE}
          community={{ raters: [], averageScore: 8.1, ratingCount: 214 }}
          initialPage={initialPage}
        />
        <AuthRequestProbe />
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

export function watched(progressHere: UserCard['progressHere']) {
  jest.mocked(usersApi.getCard).mockResolvedValue({ progressHere } as UserCard);
}

export function listing(reviews: Review[], total = reviews.length) {
  jest.mocked(reviewsApi.listForMedia).mockResolvedValue({ reviews, total });
}
