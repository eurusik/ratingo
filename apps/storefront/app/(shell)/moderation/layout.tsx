import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export default function ModerationRouteLayout({ children }: { children: ReactNode }) {
  return (
    <RouteTranslationScope
      namespaces={[
        'appointModerator',
        'fixPicture',
        'fixText',
        'moderation',
        'pullToRefresh',
        'userCard',
      ]}
    >
      {children}
    </RouteTranslationScope>
  );
}
