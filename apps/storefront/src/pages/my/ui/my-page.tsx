'use client';

import { useLibraryListParam } from '@/entities/library';
import { resolveMyRoute } from '../model/my-route';
import { MyView, MyViewSkeleton } from './my-view';

export function MyPage() {
  return <MyView {...resolveMyRoute(useLibraryListParam())} />;
}

export function MyPageSkeleton() {
  return <MyViewSkeleton list={resolveMyRoute(useLibraryListParam()).list} />;
}
