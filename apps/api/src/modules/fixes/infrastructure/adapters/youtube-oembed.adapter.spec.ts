import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';

import { YoutubeOembedAdapter } from './youtube-oembed.adapter';

const KEY = 'dQw4w9WgXcQ';

describe('YoutubeOembedAdapter', () => {
  const adapter = new YoutubeOembedAdapter({ url: 'http://youtube.test' });
  let fetched: jest.SpyInstance;
  let warned: jest.SpyInstance;

  beforeEach(() => {
    fetched = jest.spyOn(globalThis, 'fetch');
    warned = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  const answer = (status: number, body: unknown = {}) =>
    fetched.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(body), { status })),
    );

  it('asks only by the id of the video and takes its name', async () => {
    answer(200, { title: 'Dune: Part Two', author_name: 'Warner Bros.' });

    await expect(adapter.findVideo(KEY)).resolves.toEqual({ name: 'Dune: Part Two' });
    const [address, options] = fetched.mock.calls[0];
    expect(address).toBe(
      `http://youtube.test/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D${KEY}&format=json`,
    );
    expect(options).toMatchObject({ redirect: 'manual' });
  });

  it.each([{}, null, { title: 5 }])('lets a video without a name through: %p', async (body) => {
    answer(200, body);
    await expect(adapter.findVideo(KEY)).resolves.toEqual({ name: '' });
  });

  it.each([400, 401, 403, 404])('takes %p for a video that cannot be shown', async (status) => {
    answer(status);
    await expect(adapter.findVideo(KEY)).resolves.toBeNull();
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it.each([302, 429, 500])('does not take %p for an answer about the video', async (status) => {
    answer(status);
    await expect(adapter.findVideo(KEY)).rejects.toMatchObject({
      code: ErrorCode.EXTERNAL_API_ERROR,
    });
    expect(warned).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'fixes.video_lookup_failed', statusCode: status }),
    );
  });

  it('fails when there is no connection', async () => {
    fetched.mockRejectedValue(new TypeError('fetch failed'));
    await expect(adapter.findVideo(KEY)).rejects.toMatchObject({
      code: ErrorCode.EXTERNAL_API_ERROR,
    });
  });
});
