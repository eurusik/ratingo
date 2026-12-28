type RatingOpener = () => void;

const openersByTitle = new Map<string, RatingOpener>();

export function registerRatingOpener(mediaItemId: string, opener: RatingOpener): () => void {
  openersByTitle.set(mediaItemId, opener);
  return () => {
    if (openersByTitle.get(mediaItemId) === opener) openersByTitle.delete(mediaItemId);
  };
}

export function openRating(mediaItemId: string): boolean {
  const opener = openersByTitle.get(mediaItemId);
  opener?.();
  return opener !== undefined;
}
