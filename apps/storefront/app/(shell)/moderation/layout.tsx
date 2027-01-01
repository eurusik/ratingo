import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export const prefetch = 'partial';

export default function ModerationRouteLayout({ children }: { children: ReactNode }) {
  return (
    <RouteTranslationScope
      namespaces={[
        'appointModerator',
        'fixFacts',
        'fixLanguage',
        'fixPicture',
        'fixText',
        'fixTrailer',
        'moderation',
        'pullToRefresh',
        'userCard',
      ]}
    >
      {children}
    </RouteTranslationScope>
  );
}
