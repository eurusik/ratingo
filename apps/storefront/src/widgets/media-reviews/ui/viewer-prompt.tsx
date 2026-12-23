'use client';

import { Button } from '@heroui/react';
import { Pencil } from 'lucide-react';
import { presetForRating } from '@/entities/library';
import { useSignedInAction } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { formatScore, scoreFromRating } from '@/shared/lib';
import { MascotSays } from '@/shared/ui';
import { useReviewsActions } from './reviews-context';

function useComposeSignedIn(): () => void {
  const { media, compose } = useReviewsActions();
  const runSignedIn = useSignedInAction();
  return () =>
    runSignedIn(() => compose(), {
      kind: 'review',
      title: media.title,
      mediaItemId: media.mediaItemId,
    });
}

export function EmptyReviews() {
  const { dict } = useTranslation();
  const startReview = useComposeSignedIn();

  return (
    <MascotSays title={dict.reviews.empty.title} text={dict.reviews.empty.text}>
      <Button onPress={startReview} className="min-h-tap rounded-full px-5 font-bold">
        {dict.reviews.empty.action}
      </Button>
    </MascotSays>
  );
}

interface InviteCardProps {
  text: string;
  action: string;
}

function InviteCard({ text, action }: InviteCardProps) {
  const { dict } = useTranslation();
  const startReview = useComposeSignedIn();

  return (
    <div className="flex items-center gap-3 rounded-3xl bg-surface p-3.5">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{dict.reviews.guest.title}</span>
        <span className="text-[13px] text-muted">{text}</span>
      </span>
      <Button onPress={startReview} className="min-h-tap shrink-0 rounded-full px-4 font-bold">
        {action}
      </Button>
    </div>
  );
}

export function GuestPrompt() {
  const { dict } = useTranslation();
  return <InviteCard text={dict.reviews.guest.text} action={dict.reviews.guest.action} />;
}

export function ResolvingViewerPrompt() {
  const { dict } = useTranslation();
  return <InviteCard text={dict.reviews.prompt.text} action={dict.reviews.prompt.action} />;
}

export function WritePrompt() {
  const { dict, locale } = useTranslation();
  const { ownRating, compose } = useReviewsActions();
  const heading =
    ownRating === null ? (
      dict.reviews.prompt.unrated
    ) : (
      <>
        {dict.reviews.prompt.rated} <span aria-hidden>{presetForRating(ownRating)?.emoji}</span>{' '}
        {formatScore(locale, scoreFromRating(ownRating))}
      </>
    );

  return (
    <Button
      variant="ghost"
      fullWidth
      onPress={() => compose()}
      className="h-auto min-h-17 justify-start gap-3 rounded-3xl bg-surface p-3.5 text-start"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold text-foreground">{heading}</span>
        <span className="text-sm font-normal whitespace-normal text-muted">
          {dict.reviews.prompt.text}
        </span>
      </span>
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
      >
        <Pencil className="size-4.5" />
      </span>
    </Button>
  );
}
