import { toNotificationPeopleByTitle } from './notification-people.mapper';

const row = (overrides: Record<string, unknown> = {}) => ({
  mediaItemId: 'm1',
  tmdbId: 17419,
  name: 'Bryan Cranston',
  profilePath: '/cranston.jpg',
  creditGroups: ['acting'],
  notifyGroups: null,
  total: 1,
  ...overrides,
});

describe('toNotificationPeopleByTitle', () => {
  it('groups people by title, keeping their order and the total', () => {
    const byTitle = toNotificationPeopleByTitle([
      row({ total: 5 }),
      row({ tmdbId: 84497, name: 'Aaron Paul', total: 5 }),
      row({ mediaItemId: 'm2', tmdbId: 1, name: 'Vince Gilligan' }),
    ]);

    expect(byTitle.get('m1')?.total).toBe(5);
    expect(byTitle.get('m1')?.people.map((person) => person.tmdbId)).toEqual([17419, 84497]);
    expect(byTitle.get('m2')?.people.map((person) => person.name)).toEqual(['Vince Gilligan']);
  });

  it('derives the slug from the name and the profile image from the path', () => {
    const [person] = toNotificationPeopleByTitle([row()]).get('m1')?.people ?? [];

    expect(person.slug).toBe('bryan-cranston');
    expect(person.profile).not.toBeNull();
  });

  it('keeps a person without a photo', () => {
    const [person] =
      toNotificationPeopleByTitle([row({ profilePath: null })]).get('m1')?.people ?? [];

    expect(person.profile).toBeNull();
  });

  it('falls back to the person slug when nothing is left of the name', () => {
    const [person] = toNotificationPeopleByTitle([row({ name: '金城武' })]).get('m1')?.people ?? [];

    expect(person.slug).toBe('person');
  });

  it('lists the credit groups of the person in the title', () => {
    const [person] =
      toNotificationPeopleByTitle([row({ creditGroups: ['creator', 'directing'] })]).get('m1')
        ?.people ?? [];

    expect(person.groups).toEqual(['directing', 'creator']);
  });

  it('limits the groups to the roles the follow asks for', () => {
    const [person] =
      toNotificationPeopleByTitle([
        row({ creditGroups: ['acting', 'directing'], notifyGroups: ['directing'] }),
      ]).get('m1')?.people ?? [];

    expect(person.groups).toEqual(['directing']);
  });

  it('gives no groups for an event without credit groups', () => {
    const [person] =
      toNotificationPeopleByTitle([row({ creditGroups: null })]).get('m1')?.people ?? [];

    expect(person.groups).toEqual([]);
  });
});
