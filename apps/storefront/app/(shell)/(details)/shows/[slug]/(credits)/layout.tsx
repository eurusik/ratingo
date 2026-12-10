import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export default function CreditsRouteLayout({ children }: { children: ReactNode }) {
  return <RouteTranslationScope namespaces={['credits']}>{children}</RouteTranslationScope>;
}
