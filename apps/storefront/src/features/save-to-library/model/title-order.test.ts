import { createTitleOrder } from './title-order';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('createTitleOrder', () => {
  it('runs changes to the same title one after another', async () => {
    const inTitleOrder = createTitleOrder();
    const first = deferred();
    const order: string[] = [];

    const a = inTitleOrder('dune', async () => {
      await first.promise;
      order.push('first');
    });
    const b = inTitleOrder('dune', async () => {
      order.push('second');
    });
    await Promise.resolve();
    expect(order).toEqual([]);

    first.resolve();
    await Promise.all([a, b]);
    expect(order).toEqual(['first', 'second']);
  });

  it('does not make another title wait', async () => {
    const inTitleOrder = createTitleOrder();
    const stuck = deferred();
    void inTitleOrder('dune', () => stuck.promise);

    await expect(inTitleOrder('arrival', async () => 'saved')).resolves.toBe('saved');
  });

  it('runs the next change even when the previous one failed', async () => {
    const inTitleOrder = createTitleOrder();
    const failed = inTitleOrder('dune', async () => {
      throw new Error('offline');
    });
    const next = inTitleOrder('dune', async () => 'saved');

    await expect(failed).rejects.toThrow('offline');
    await expect(next).resolves.toBe('saved');
  });
});
