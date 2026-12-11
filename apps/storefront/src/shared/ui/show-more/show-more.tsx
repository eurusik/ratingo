'use client';

import { useState } from 'react';
import { Button, Spinner } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { useInfiniteSentinel } from '@/shared/lib';
import { BackToTopInline, LIST_END_PROPS, useIsLongPage } from '../back-to-top';

interface ShowMoreProps {
  hasMore: boolean;
  isLoading?: boolean;
  label: string;
  loadingLabel: string;
  rearmKey: number;
  hasBackToTop?: boolean;
  onMore: () => void;
}

export function ShowMore({
  hasMore,
  isLoading = false,
  label,
  loadingLabel,
  rearmKey,
  hasBackToTop = true,
  onMore,
}: ShowMoreProps) {
  const { dict } = useTranslation();
  const isLongPage = useIsLongPage() && hasBackToTop;
  const [isScrolling, setIsScrolling] = useState(false);
  const sentinelRef = useInfiniteSentinel({
    onReach: onMore,
    isEnabled: isScrolling && hasMore && !isLoading,
    rearmKey,
  });

  if (!hasMore) {
    if (!isLongPage) return null;
    return (
      <div {...LIST_END_PROPS} className="flex flex-col items-center gap-1 pt-2">
        <span className="text-[13px] text-muted">{dict.common.listEnd}</span>
        <BackToTopInline />
      </div>
    );
  }

  if (isScrolling) {
    return (
      <div
        {...LIST_END_PROPS}
        ref={sentinelRef}
        className="flex min-h-tap items-center justify-center"
      >
        {isLoading ? <Spinner size="sm" aria-label={loadingLabel} /> : null}
      </div>
    );
  }

  return (
    <div {...LIST_END_PROPS} className="flex flex-wrap items-center justify-center gap-2">
      <Button
        variant="secondary"
        isPending={isLoading}
        onPress={() => {
          setIsScrolling(true);
          onMore();
        }}
        className="min-h-tap rounded-full px-5"
      >
        {label}
      </Button>
      {isLongPage ? <BackToTopInline /> : null}
    </div>
  );
}
