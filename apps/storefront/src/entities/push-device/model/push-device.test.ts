import { pushApi } from '@/shared/api';
import { checkPushDevice, forgetPushDevice, turnPushOff, turnPushOn } from './push-device';
import { pushOwner } from './push-owner';
import { pushState } from './push-state';

jest.mock('@/shared/api', () => ({ pushApi: { register: jest.fn(), remove: jest.fn() } }));
jest.mock('@/shared/config', () => ({
  ...jest.requireActual('@/shared/config'),
  SERVICE_WORKER_ENABLED: true,
}));

const ACCOUNT = { userId: 'user-1', publicKey: 'BAAA', locale: 'uk' as const };
const ENDPOINT = 'https://push.example/device-1';

const register = jest.mocked(pushApi.register);
const remove = jest.mocked(pushApi.remove);

let subscribed: PushSubscription | null;
const unsubscribe = jest.fn();
const subscribe = jest.fn();
const requestPermission = jest.fn();

const subscription = () =>
  ({
    endpoint: ENDPOINT,
    options: { applicationServerKey: null },
    toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe,
  }) as unknown as PushSubscription;

function setPermission(permission: NotificationPermission) {
  Object.assign(globalThis, { Notification: { permission, requestPermission } });
}

describe('push on this device', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    window.localStorage.clear();
    pushState.forget();
    subscribed = null;
    unsubscribe.mockImplementation(async () => {
      subscribed = null;
      return true;
    });
    subscribe.mockImplementation(async () => (subscribed = subscription()));
    register.mockResolvedValue({ success: true });
    remove.mockResolvedValue({ success: true });
    setPermission('default');
    requestPermission.mockImplementation(async () => {
      setPermission('granted');
      return 'granted';
    });
    const registration = {
      update: jest.fn().mockResolvedValue(undefined),
      pushManager: { getSubscription: async () => subscribed, subscribe },
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration), getRegistration: async () => registration },
    });
    Object.assign(window, { PushManager: class {} });
  });

  it('is not offered by a server without keys', async () => {
    await checkPushDevice({ ...ACCOUNT, publicKey: null });

    expect(pushState.read()).toEqual({ status: 'unavailable' });
  });

  it('registers the device for the account that turned it on', async () => {
    await expect(turnPushOn(ACCOUNT)).resolves.toBe('on');

    expect(register).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: ENDPOINT, p256dh: 'p', auth: 'a', locale: 'uk' }),
    );
    expect(pushOwner.read()).toBe('user-1');
    expect(pushState.read()).toEqual({ status: 'on' });
  });

  it('treats a dismissed system dialog as no answer', async () => {
    requestPermission.mockResolvedValue('default');

    await expect(turnPushOn(ACCOUNT)).resolves.toBe('dismissed');

    expect(pushState.read()).toEqual({ status: 'off', isLost: false });
  });

  it('remembers a refusal in the system dialog', async () => {
    requestPermission.mockResolvedValue('denied');

    await expect(turnPushOn(ACCOUNT)).resolves.toBe('blocked');

    expect(pushState.read()).toEqual({ status: 'blocked' });
  });

  it('does not spend the system dialog without internet', async () => {
    jest.spyOn(navigator, 'onLine', 'get').mockReturnValueOnce(false);

    await expect(turnPushOn(ACCOUNT)).resolves.toBe('offline');

    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('leaves no subscription behind when the server did not save the device', async () => {
    register.mockRejectedValue(new Error('500'));

    await expect(turnPushOn(ACCOUNT)).resolves.toBe('failed');

    expect(subscribed).toBeNull();
    expect(pushState.read()).toEqual({ status: 'off', isLost: false });
  });

  it('quietly subscribes again when the phone dropped the subscription', async () => {
    pushOwner.write('user-1');
    setPermission('granted');

    await checkPushDevice(ACCOUNT);

    expect(subscribe).toHaveBeenCalled();
    expect(pushState.read()).toEqual({ status: 'on' });
  });

  it('says the subscription is lost when it could not come back', async () => {
    pushOwner.write('user-1');
    setPermission('granted');
    subscribe.mockRejectedValue(new Error('no push service'));

    await checkPushDevice(ACCOUNT);

    expect(pushState.read()).toEqual({ status: 'off', isLost: true });
  });

  it('asks another account again instead of taking over the device', async () => {
    await turnPushOn(ACCOUNT);
    register.mockClear();

    await checkPushDevice({ ...ACCOUNT, userId: 'user-2' });

    expect(register).not.toHaveBeenCalled();
    expect(subscribed).toBeNull();
    expect(pushState.read()).toEqual({ status: 'off', isLost: false });
  });

  it('removes the device from the server when turned off', async () => {
    await turnPushOn(ACCOUNT);

    await turnPushOff();

    expect(remove).toHaveBeenCalledWith(ENDPOINT);
    expect(subscribed).toBeNull();
    expect(pushOwner.read()).toBeNull();
  });

  it('stops banners on this device after signing out', async () => {
    await turnPushOn(ACCOUNT);

    await forgetPushDevice();

    expect(subscribed).toBeNull();
    expect(pushState.read()).toEqual({ status: 'unknown' });
  });
});
