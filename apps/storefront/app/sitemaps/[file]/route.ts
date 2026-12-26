import { respondWithSitemapFile } from '@/app/seo';

interface SitemapFileContext {
  params: Promise<{ file: string }>;
}

export async function GET(_request: Request, { params }: SitemapFileContext) {
  const { file } = await params;
  return respondWithSitemapFile(file);
}
