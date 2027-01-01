import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export const prefetch = 'partial';

export default function DetailsRouteLayout({ children }: { children: ReactNode }) {
  return (
    <RouteTranslationScope
      namespaces={[
        'appointModerator',
        'castRole',
        'details',
        'fixBackdrop',
        'fixFacts',
        'fixLanguage',
        'fixPicture',
        'fixText',
        'fixStills',
        'fixTrailer',
        'knownPeople',
        'library',
        'rail',
        'refreshTitle',
        'release',
        'reminder',
        'reviews',
        'userCard',
      ]}
    >
      {children}
    </RouteTranslationScope>
  );
}
