import { respondWithTitlesSitemap } from '@/app/seo';

export function GET() {
  return respondWithTitlesSitemap('shows');
}
