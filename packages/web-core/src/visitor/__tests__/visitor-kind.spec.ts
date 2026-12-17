import { CLIENT_IP_HEADER, VISITOR_KIND, VISITOR_KIND_HEADER } from '../visitor-kind';

describe('visitor wire contract', () => {
  it('pins the kinds and headers the API reads', () => {
    expect(Object.values(VISITOR_KIND)).toEqual([
      'human',
      'search',
      'ai_search',
      'ai_training',
      'other_bot',
    ]);
    expect([VISITOR_KIND_HEADER, CLIENT_IP_HEADER]).toEqual([
      'x-ratingo-visitor-kind',
      'x-ratingo-client-ip',
    ]);
  });
});
