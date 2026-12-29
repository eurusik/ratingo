import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export default function DetailsRouteLayout({ children }: { children: ReactNode }) {
  return (
    <RouteTranslationScope
      namespaces={[
        'appointModerator',
        'castRole',
        'details',
        'fixText',
        'knownPeople',
        'library',
        'reminder',
        'reviews',
        'userCard',
      ]}
    >
      {children}
    </RouteTranslationScope>
  );
}
