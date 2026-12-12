import { cacheLife } from 'next/cache';
import { createSerwistRoute } from '@serwist/turbopack';
import { serviceWorkerRouteOptions } from '@/app/service-worker';

const serwist = createSerwistRoute(serviceWorkerRouteOptions);

export const { generateStaticParams } = serwist;

interface SerwistFile {
  body: string;
  contentType: string;
}

async function serwistFile(path: string): Promise<SerwistFile> {
  'use cache';
  cacheLife('max');
  const response = await serwist.GET(new Request('http://localhost/') as never, {
    params: Promise.resolve({ path }),
  });
  return {
    body: await response.text(),
    contentType: response.headers.get('Content-Type') ?? 'text/plain',
  };
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string }> }) {
  const { path } = await params;
  const { body, contentType } = await serwistFile(path);
  return new Response(body, {
    headers: { 'Content-Type': contentType, 'Service-Worker-Allowed': '/' },
  });
}
