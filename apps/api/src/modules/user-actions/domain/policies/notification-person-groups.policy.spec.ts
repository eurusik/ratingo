import * as fc from 'fast-check';

import { CREDIT_GROUP_VALUES } from '@/modules/people/public';

import { NOTIFICATION_PERSON_GROUP_ORDER } from '../constants/person-work-notification.constants';

import { notificationPersonGroups } from './notification-person-groups.policy';

const groupArb = fc.constantFrom(...NOTIFICATION_PERSON_GROUP_ORDER, 'producing', 'sound');
const groupsArb = fc.array(groupArb, { maxLength: 8 });

describe('notificationPersonGroups', () => {
  it('knows exactly the credit groups of the people module', () => {
    expect([...NOTIFICATION_PERSON_GROUP_ORDER].sort()).toEqual([...CREDIT_GROUP_VALUES].sort());
  });

  it('keeps the groups of the event in canonical order', () => {
    expect(notificationPersonGroups(['creator', 'acting'], null)).toEqual(['acting', 'creator']);
  });

  it('keeps only the groups the follow asks for', () => {
    expect(notificationPersonGroups(['acting', 'directing'], ['directing'])).toEqual(['directing']);
  });

  it('is empty when the event has no groups', () => {
    expect(notificationPersonGroups(null, null)).toEqual([]);
    expect(notificationPersonGroups([], ['acting'])).toEqual([]);
  });

  it('drops groups outside the notification roles', () => {
    expect(notificationPersonGroups(['producing', 'acting'], null)).toEqual(['acting']);
  });

  it('only returns known groups of the event, without duplicates', () => {
    fc.assert(
      fc.property(groupsArb, fc.option(groupsArb, { nil: null }), (eventGroups, notifyGroups) => {
        const result = notificationPersonGroups(eventGroups, notifyGroups);

        const allowedByFollow = result.every((group) => notifyGroups?.includes(group) ?? true);
        expect(new Set(result).size).toBe(result.length);
        expect(result.every((group) => eventGroups.includes(group))).toBe(true);
        expect(allowedByFollow).toBe(true);
      }),
    );
  });

  it('never loses a role that both the event and the follow have', () => {
    fc.assert(
      fc.property(groupsArb, groupsArb, (eventGroups, notifyGroups) => {
        const result = notificationPersonGroups(eventGroups, notifyGroups);

        for (const group of NOTIFICATION_PERSON_GROUP_ORDER) {
          expect(result.includes(group)).toBe(
            eventGroups.includes(group) && notifyGroups.includes(group),
          );
        }
      }),
    );
  });
});
