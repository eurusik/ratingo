import { MyPageSkeleton } from '@/pages/my';

export default function MyLoading() {
  return (
    <div className="animate-skeleton-in">
      <MyPageSkeleton />
    </div>
  );
}
