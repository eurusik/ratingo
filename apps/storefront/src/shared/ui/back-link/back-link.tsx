'use client';

import type { MouseEvent, ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isPlainClick, navigateBack, staysOnPage } from '@/shared/lib';

interface BackLinkProps {
  fallbackHref: string;
  className?: string;
  'aria-label'?: string;
  returnsOnlyToFallback?: boolean;
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}

export function BackLink({
  fallbackHref,
  className,
  'aria-label': ariaLabel,
  returnsOnlyToFallback = false,
  onNavigate,
  children,
}: BackLinkProps) {
  const router = useRouter();

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onNavigate?.(event);
    if (event.defaultPrevented || !isPlainClick(event)) return;
    if (staysOnPage(fallbackHref)) return;
    event.preventDefault();
    void navigateBack(router, fallbackHref, { returnsOnlyToFallback });
  };

  return (
    <Link href={fallbackHref} className={className} aria-label={ariaLabel} onClick={onClick}>
      {children}
    </Link>
  );
}
