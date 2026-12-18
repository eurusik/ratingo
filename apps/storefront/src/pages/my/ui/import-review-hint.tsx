'use client';

import { Button, buttonVariants } from '@heroui/react';
import { ArrowDownToLine, X } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { IMPORT_REVIEW_ROUTE } from '@/shared/config';
import { formatCount, useTranslation } from '@/shared/i18n';
import { ForwardLink } from '@/shared/ui';
import { importReviewHint } from '../model/import-review-hint';
import {
  useDismissImportReviewHint,
  useImportReviewSummary,
} from '../model/import-review-hint-queries';

export function ImportReviewHint() {
  const { dict, locale } = useTranslation();
  const summary = useImportReviewSummary();
  const dismiss = useDismissImportReviewHint();
  const hint = importReviewHint(summary.data);
  if (!hint) return null;

  const texts = dict.my.history.importHint;

  return (
    <aside
      aria-label={texts.label}
      className="flex items-center gap-3 rounded-[20px] bg-surface py-3 ps-3.5 pe-1 md:gap-3.5 md:pe-2"
    >
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent"
      >
        <ArrowDownToLine className="size-5" strokeWidth={2} />
      </span>
      <p className="min-w-0 flex-1 text-sm leading-snug text-foreground/85">
        {formatCount(hint.count, texts[hint.kind], locale)}{' '}
        <ForwardLink
          href={IMPORT_REVIEW_ROUTE}
          aria-label={texts.reviewLabel}
          className="-my-2.5 inline-block py-2.5 font-bold text-accent md:hidden"
        >
          {texts.review}
        </ForwardLink>
      </p>
      <ForwardLink
        href={IMPORT_REVIEW_ROUTE}
        aria-label={texts.reviewLabel}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'shrink-0 max-md:hidden')}
      >
        {texts.review}
      </ForwardLink>
      <Button
        isIconOnly
        variant="ghost"
        aria-label={texts.close}
        onPress={() => dismiss.mutate()}
        className="size-11 shrink-0 rounded-full text-muted"
      >
        <X aria-hidden className="size-4.5" />
      </Button>
    </aside>
  );
}
