export class TitleCreditsRefreshedEvent {
  static readonly eventName = 'title.credits.refreshed';

  constructor(public readonly mediaItemId: string) {}
}
