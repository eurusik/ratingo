'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { cn } from '@ratingo/web-core/lib';
import { onNavigationTransitionEnd, pendingArtImageFor } from '@/shared/lib';

interface ArrivingArtProps {
  fallback?: ReactNode;
  fadesAfterArrival?: boolean;
}

export function ArrivingArt({ fallback = null, fadesAfterArrival = false }: ArrivingArtProps) {
  const pathname = usePathname() ?? '';
  const [imageUrl] = useState(() => pendingArtImageFor(pathname));
  const [hasArrived, setHasArrived] = useState(false);

  useEffect(() => {
    if (!fadesAfterArrival || !imageUrl) return;
    return onNavigationTransitionEnd(() => setHasArrived(true));
  }, [fadesAfterArrival, imageUrl]);

  if (!imageUrl) return fallback;

  return (
    <Image
      src={imageUrl}
      alt=""
      fill
      unoptimized
      loading="eager"
      decoding="sync"
      sizes="240px"
      className={cn(
        'object-cover',
        fadesAfterArrival &&
          'pointer-events-none transition-opacity duration-500 ease-out motion-reduce:transition-none',
        hasArrived && 'opacity-0',
      )}
    />
  );
}
