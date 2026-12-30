jest.mock('ky', () => ({ __esModule: true, default: { create: jest.fn() } }));
jest.mock('../send-file', () => ({ sendFile: jest.fn() }));
jest.mock('../../auth/refresh', () => ({ refreshTokens: jest.fn(), isRefreshEndpoint: jest.fn() }));

import { refreshTokens } from '../../auth/refresh';
import { tokenStorage } from '../../auth/token-storage';
import { apiUpload, configureApiClient, setTokenGetter } from '../client';
import { ApiError } from '../error';
import { sendFile } from '../send-file';

const FILE = new File(['picture'], 'poster.png');
const SAVED = { status: 200, body: { success: true, data: { path: '/own/p1.jpg' } } };
const EXPIRED = {
  status: 401,
  body: { success: false, error: { code: 'UNAUTHORIZED', statusCode: 401, message: 'Expired' } },
};
const send = jest.mocked(sendFile);
const refresh = jest.mocked(refreshTokens);

describe('apiUpload', () => {
  const onSignedOut = jest.fn();
  let token = 'old';

  beforeEach(() => {
    jest.clearAllMocks();
    send.mockReset();
    refresh.mockReset();
    token = 'old';
    configureApiClient({ baseUrl: 'http://api.test/api/', headers: { 'x-app': 'site' } });
    setTokenGetter(() => token);
    window.addEventListener('auth:unauthorized', onSignedOut);
  });

  afterEach(() => window.removeEventListener('auth:unauthorized', onSignedOut));

  it('sends the file with the token and returns the data', async () => {
    send.mockResolvedValue(SAVED);

    await expect(apiUpload('titles/1/images', FILE)).resolves.toEqual({ path: '/own/p1.jpg' });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'http://api.test/api/titles/1/images',
        headers: { 'x-app': 'site', Authorization: 'Bearer old' },
        file: FILE,
      }),
    );
  });

  it('sends it once more with a new token when the old one has expired', async () => {
    send.mockResolvedValueOnce(EXPIRED).mockResolvedValueOnce(SAVED);
    refresh.mockImplementation(async () => {
      token = 'new';
      return {} as never;
    });

    await expect(apiUpload('titles/1/images', FILE)).resolves.toEqual({ path: '/own/p1.jpg' });
    expect(send.mock.calls[1]?.[0].headers).toMatchObject({ Authorization: 'Bearer new' });
  });

  it('does not try for the third time', async () => {
    send.mockResolvedValue(EXPIRED);
    refresh.mockResolvedValue({} as never);

    await expect(apiUpload('titles/1/images', FILE)).rejects.toMatchObject({ statusCode: 401 });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('ends the session only when the server refuses to renew it', async () => {
    const clear = jest.spyOn(tokenStorage, 'clearTokens');
    send.mockResolvedValue(EXPIRED);
    refresh.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(apiUpload('titles/1/images', FILE)).rejects.toMatchObject({ statusCode: 401 });
    expect(clear).not.toHaveBeenCalled();

    refresh.mockRejectedValueOnce(new ApiError('UNAUTHORIZED', 401, 'Revoked'));
    await expect(apiUpload('titles/1/images', FILE)).rejects.toMatchObject({ statusCode: 401 });
    expect(clear).toHaveBeenCalledTimes(1);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
  });

  it('tells why the server refused the file', async () => {
    const error = {
      code: 'INVALID_FIX_VALUE',
      statusCode: 400,
      message: 'Refused',
      details: { problem: 'too_small' },
    };
    send.mockResolvedValue({ status: 400, body: { success: false, error } });

    await expect(apiUpload('titles/1/images', FILE)).rejects.toMatchObject(error);
  });

  it('keeps the status of an answer without a body', async () => {
    send.mockResolvedValue({ status: 502, body: null });

    await expect(apiUpload('titles/1/images', FILE)).rejects.toMatchObject({
      code: 'UNKNOWN',
      statusCode: 502,
    });
  });
});
