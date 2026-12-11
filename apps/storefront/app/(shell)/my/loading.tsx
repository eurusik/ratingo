import { MyPageSkeleton } from '@/pages/my';

export default function MyLoading() {
  return (
    <div className="flex flex-1 flex-col animate-skeleton-in">
      <MyPageSkeleton />
    </div>
  );
}
