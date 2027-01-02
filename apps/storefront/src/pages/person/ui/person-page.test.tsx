import { connection } from 'next/server';
import { resolvePerson } from '../api/resolve-person';
import { personFixture } from '../model/person-fixtures.testing';
import { PersonPage } from './person-page';

jest.mock('next/server', () => ({ connection: jest.fn() }));
jest.mock('../api/resolve-person', () => ({ resolvePerson: jest.fn() }));
jest.mock('./person-view', () => ({ PersonView: () => null }));

describe('PersonPage', () => {
  it('takes the time of the visit, not of the prerender', async () => {
    jest.useFakeTimers({ now: new Date('2027-01-01T12:00:00Z') });
    jest.mocked(resolvePerson).mockResolvedValue(personFixture());
    let visitorArrives = () => {};
    jest
      .mocked(connection)
      .mockReturnValue(new Promise<void>((resolve) => (visitorArrives = resolve)));

    const page = PersonPage({
      param: '137427-denis-villeneuve',
      visitor: { kind: 'human', clientIp: null },
    });
    await jest.advanceTimersByTimeAsync(60_000);
    visitorArrives();

    const [, view] = (await page).props.children;
    expect(view.props.loadedAt).toBe(Date.parse('2027-01-01T12:01:00Z'));
    jest.useRealTimers();
  });
});
