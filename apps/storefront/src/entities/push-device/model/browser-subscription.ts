const WORKER_WAIT_MS = 10_000;
const BASE64_GROUP = 4;

class ServiceWorkerNotReadyError extends Error {
  constructor() {
    super('The service worker did not start in time');
  }
}

function inTime<T>(work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new ServiceWorkerNotReadyError()), WORKER_WAIT_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

function whenActivated(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return;
      worker.removeEventListener('statechange', check);
      resolve();
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

async function latestRegistration(): Promise<ServiceWorkerRegistration> {
  const registration = await inTime(navigator.serviceWorker.ready);
  await registration.update().catch(() => undefined);
  const incoming = registration.installing ?? registration.waiting;
  if (incoming) await inTime(whenActivated(incoming));
  return registration;
}

function keyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const base64 = publicKey.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / BASE64_GROUP) * BASE64_GROUP, '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function usesKey({ options }: PushSubscription, key: Uint8Array): boolean {
  if (!options.applicationServerKey) return true;
  const used = new Uint8Array(options.applicationServerKey);
  return used.length === key.length && used.every((byte, index) => byte === key[index]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function subscribeBrowser(publicKey: string): Promise<PushSubscription> {
  const { pushManager } = await latestRegistration();
  const key = keyBytes(publicKey);
  const existing = await pushManager.getSubscription();
  if (existing && usesKey(existing, key)) return existing;
  await existing?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}
