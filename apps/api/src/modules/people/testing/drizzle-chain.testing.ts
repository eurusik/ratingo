const CHAIN_METHODS = [
  'select',
  'from',
  'where',
  'orderBy',
  'limit',
  'insert',
  'values',
  'onConflictDoUpdate',
  'onConflictDoNothing',
  'update',
  'set',
  'delete',
  'returning',
] as const;

type ChainMethod = (typeof CHAIN_METHODS)[number];

export type DrizzleChain = Record<ChainMethod, jest.Mock>;

export function drizzleChain(result: unknown = [], failure?: Error): DrizzleChain {
  const chain = {} as Record<ChainMethod, jest.Mock>;
  for (const method of CHAIN_METHODS) {
    chain[method] = jest.fn().mockReturnValue(chain);
  }
  const settled = failure === undefined ? Promise.resolve(result) : Promise.reject(failure);
  settled.catch(() => undefined);
  return Object.assign(chain, { then: settled.then.bind(settled) });
}
