'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@ratingo/web-core/lib';
import { onNavigationTransitionEnd, pendingArtPictureFor } from '@/shared/lib';

interface ArrivingArtProps {
  fallback?: ReactNode;
  fadesAfterArrival?: boolean;
}

export function ArrivingArt({ fallback = null, fadesAfterArrival = false }: ArrivingArtProps) {
  const pathname = usePathname() ?? '';
  const [picture] = useState(() => pendingArtPictureFor(pathname));
  const [hasArrived, setHasArrived] = useState(false);
  const frame = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (picture) frame.current?.append(picture);
  }, [picture]);

  useEffect(() => {
    if (!fadesAfterArrival || !picture) return;
    return onNavigationTransitionEnd(() => setHasArrived(true));
  }, [fadesAfterArrival, picture]);

  if (!picture) return fallback;

  return (
    <span
      ref={frame}
      className={cn(
        'absolute inset-0 block',
        fadesAfterArrival &&
          'pointer-events-none transition-opacity duration-500 ease-out motion-reduce:transition-none',
        hasArrived && 'opacity-0',
      )}
    />
  );
}
