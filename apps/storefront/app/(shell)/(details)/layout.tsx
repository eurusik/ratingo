import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export default function DetailsRouteLayout({ children }: { children: ReactNode }) {
  return (
    <RouteTranslationScope
      namespaces={[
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
