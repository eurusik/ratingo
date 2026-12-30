import { sendFile } from '../send-file';

class FakeRequest {
  static last: FakeRequest;
  upload: { onprogress?: (event: { loaded: number; total: number }) => void } = {};
  timeout = 0;
  status = 0;
  responseText = '';
  onload?: () => void;
  onerror?: () => void;
  ontimeout?: () => void;
  onabort?: () => void;
  onloadend?: () => void;
  open = jest.fn();
  setRequestHeader = jest.fn();
  send = jest.fn();
  abort = jest.fn(() => {
    this.onabort?.();
    this.onloadend?.();
  });

  constructor() {
    FakeRequest.last = this;
  }

  answer(status: number, responseText: string) {
    this.status = status;
    this.responseText = responseText;
    this.onload?.();
    this.onloadend?.();
  }
}

const FILE = new File(['picture'], 'poster.png', { type: 'image/png' });
const REQUEST = {
  url: 'http://api.test/images?kind=poster',
  headers: { Authorization: 'Bearer token' },
  file: FILE,
};

describe('sendFile', () => {
  const original = global.XMLHttpRequest;

  beforeEach(() => {
    global.XMLHttpRequest = FakeRequest as never;
  });

  afterEach(() => {
    global.XMLHttpRequest = original;
  });

  it('sends the file as a form with the headers', async () => {
    const sending = sendFile(REQUEST);
    const request = FakeRequest.last;
    request.answer(200, '{"success":true}');

    await expect(sending).resolves.toEqual({ status: 200, body: { success: true } });
    expect(request.open).toHaveBeenCalledWith('POST', REQUEST.url);
    expect(request.setRequestHeader).toHaveBeenCalledWith('Authorization', 'Bearer token');
    const [form] = request.send.mock.calls[0] as [FormData];
    expect(form.get('file')).toMatchObject({ name: 'poster.png', type: 'image/png' });
  });

  it('tells how much is sent', () => {
    const onProgress = jest.fn();
    void sendFile({ ...REQUEST, onProgress });

    FakeRequest.last.upload.onprogress?.({ loaded: 0, total: 0 });
    FakeRequest.last.upload.onprogress?.({ loaded: 50, total: 200 });

    expect(onProgress.mock.calls).toEqual([[0.25]]);
  });

  it('reads an answer that is not JSON as an empty one', async () => {
    const sending = sendFile(REQUEST);
    FakeRequest.last.answer(502, '<html>');

    await expect(sending).resolves.toEqual({ status: 502, body: null });
  });

  it.each([
    ['onerror', 'TypeError'],
    ['ontimeout', 'TimeoutError'],
  ] as const)('fails after %s', async (event, name) => {
    const sending = sendFile(REQUEST);
    FakeRequest.last[event]?.();

    await expect(sending).rejects.toMatchObject({ name });
  });

  it('stops when it is cancelled', async () => {
    const controller = new AbortController();
    const sending = sendFile({ ...REQUEST, signal: controller.signal });
    controller.abort();

    await expect(sending).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeRequest.last.abort).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when it was cancelled before the start', async () => {
    const sending = sendFile({ ...REQUEST, signal: AbortSignal.abort() });

    await expect(sending).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeRequest.last.send).not.toHaveBeenCalled();
  });
});
