'use client';

import type { ComponentProps, MouseEvent } from 'react';
import Link from 'next/link';
import { isPlainClick, replaceCurrentVisit } from '@/shared/lib';

export function InPlaceLink({ replace, onClick, ...props }: ComponentProps<typeof Link>) {
  const recordReplacement = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (!replace || event.defaultPrevented || !isPlainClick(event)) return;
    replaceCurrentVisit(event.currentTarget.href);
  };

  return <Link replace={replace} onClick={recordReplacement} {...props} />;
}
