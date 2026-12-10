import type { ReactNode } from 'react';
import { RouteTranslationScope } from '@/app/entrypoint';

export default function PeopleRouteLayout({ children }: { children: ReactNode }) {
  return (
    <RouteTranslationScope namespaces={['personPage', 'rail']}>{children}</RouteTranslationScope>
  );
}
