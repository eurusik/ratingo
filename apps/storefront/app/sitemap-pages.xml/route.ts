import { respondWithPagesSitemap } from '@/app/seo';

export function GET() {
  return respondWithPagesSitemap();
}
