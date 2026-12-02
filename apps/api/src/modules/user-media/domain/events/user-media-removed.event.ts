export class UserMediaRemovedEvent {
  static readonly eventName = 'user-media.removed';

  constructor(
    public readonly userId: string,
    public readonly mediaItemId: string,
  ) {}
}
