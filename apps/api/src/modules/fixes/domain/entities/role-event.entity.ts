export const RoleAction = { GRANTED: 'granted', REVOKED: 'revoked' } as const;
export type RoleActionType = (typeof RoleAction)[keyof typeof RoleAction];

interface RoleEventPerson {
  username: string;
}

export interface RoleEvent {
  id: string;
  action: RoleActionType;
  person: RoleEventPerson | null;
  actor: RoleEventPerson | null;
  createdAt: Date;
}
