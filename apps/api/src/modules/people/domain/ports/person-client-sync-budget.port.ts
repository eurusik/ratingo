export interface IPersonClientSyncBudget {
  take(clientKey: string): Promise<number>;
}

export const PERSON_CLIENT_SYNC_BUDGET_PORT = Symbol('PERSON_CLIENT_SYNC_BUDGET_PORT');
