import type { components } from '@ratingo/api-contract';
import { apiGet, apiPost, apiPut } from '@ratingo/web-core/api';

export type PushConfig = components['schemas']['PushConfigDto'];
export type PushDeviceRegistration = components['schemas']['RegisterPushDeviceDto'];

type PushDeviceResult = components['schemas']['PushDeviceResultDto'];

export const pushApi = {
  config(): Promise<PushConfig> {
    return apiGet<PushConfig>('me/push/config');
  },

  register(device: PushDeviceRegistration): Promise<PushDeviceResult> {
    return apiPut<PushDeviceResult>('me/push/device', device);
  },

  remove(endpoint: string): Promise<PushDeviceResult> {
    return apiPost<PushDeviceResult>('me/push/device/remove', { endpoint });
  },
} as const;
