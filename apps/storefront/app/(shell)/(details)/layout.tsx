import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export default function DetailsRouteLayout({ children }: { children: ReactNode }) {
  return (
    <RouteTranslationScope
      namespaces={[
        'appointModerator',
        'castRole',
        'details',
        'fixPicture',
        'fixText',
        'knownPeople',
        'library',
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
