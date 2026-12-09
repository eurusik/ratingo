export type TitleOrder = <T>(mediaItemId: string, task: () => Promise<T>) => Promise<T>;

export function createTitleOrder(): TitleOrder {
  const pendingByTitle = new Map<string, Promise<void>>();

  return (mediaItemId, task) => {
    const previous = pendingByTitle.get(mediaItemId) ?? Promise.resolve();
    const result = previous.then(task);
    const settled = result.then(
      () => undefined,
      () => undefined,
    );
    pendingByTitle.set(mediaItemId, settled);
    void settled.then(() => {
      if (pendingByTitle.get(mediaItemId) === settled) pendingByTitle.delete(mediaItemId);
    });
    return result;
  };
}
