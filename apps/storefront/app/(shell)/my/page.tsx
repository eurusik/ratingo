import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { MyPage, myMetadata } from '@/pages/my';

export async function generateMetadata(): Promise<Metadata> {
  return myMetadata(await getRequestLocale());
}

export default function MyRoute() {
  return <MyPage />;
}
