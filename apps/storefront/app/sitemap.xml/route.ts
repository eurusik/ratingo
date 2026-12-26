import { respondWithSitemapIndex } from '@/app/seo';

export function GET() {
  return respondWithSitemapIndex();
}
