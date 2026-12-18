import { headers } from 'next/headers';
import { VISITOR_KIND } from '@ratingo/web-core/visitor';
import { getRequestVisitor } from './request-visitor';

jest.mock('next/headers', () => ({ headers: jest.fn() }));

const requestWith = (values: Record<string, string>) =>
  jest.mocked(headers).mockResolvedValue(new Headers(values) as never);

describe('getRequestVisitor', () => {
  it('reads who is asking and from where', async () => {
    requestWith({
      'user-agent': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2',
      'cf-connecting-ip': '35.209.221.99',
    });

    await expect(getRequestVisitor()).resolves.toEqual({
      kind: VISITOR_KIND.AI_TRAINING,
      clientIp: '35.209.221.99',
    });
  });

  it('knows no address when no proxy sent one', async () => {
    requestWith({
      'user-agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    });

    await expect(getRequestVisitor()).resolves.toEqual({
      kind: VISITOR_KIND.HUMAN,
      clientIp: null,
    });
  });
});
