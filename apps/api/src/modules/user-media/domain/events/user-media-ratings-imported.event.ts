export class UserMediaRatingsImportedEvent {
  static readonly eventName = 'user-media.ratings-imported';

  constructor(public readonly mediaItemIds: readonly string[]) {}
}
