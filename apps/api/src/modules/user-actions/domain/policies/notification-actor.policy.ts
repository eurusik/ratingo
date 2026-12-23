export interface NotificationActor {
  id: string;
  username: string;
  avatarUrl: string | null;
  isProfilePublic: boolean;
}

export interface NotificationActorView {
  username: string | null;
  avatarUrl: string | null;
  anonymous: boolean;
}

export function toActorView(actor: NotificationActor): NotificationActorView {
  const anonymous = !actor.isProfilePublic;
  return {
    username: anonymous ? null : actor.username,
    avatarUrl: anonymous ? null : actor.avatarUrl,
    anonymous,
  };
}
