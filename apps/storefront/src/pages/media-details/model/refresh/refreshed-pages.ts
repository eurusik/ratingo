'use client';

export type PageUpdate =
  { kind: 'changed'; summary?: string } | { kind: 'same' } | { kind: 'left' };

type UpdatePage = () => Promise<PageUpdate>;

const LEFT: PageUpdate = { kind: 'left' };

const openPages = new Map<string, UpdatePage>();
const missedByPage = new Set<string>();

export function onTitleRefreshed(mediaItemId: string, updatePage: UpdatePage): () => void {
  openPages.set(mediaItemId, updatePage);
  if (missedByPage.delete(mediaItemId)) void updatePage();
  return () => {
    if (openPages.get(mediaItemId) === updatePage) openPages.delete(mediaItemId);
  };
}

export async function showRefreshed(mediaItemId: string): Promise<PageUpdate> {
  const updatePage = openPages.get(mediaItemId);
  const update = updatePage ? await updatePage() : LEFT;
  if (update.kind === 'left') missedByPage.add(mediaItemId);
  return update;
}
