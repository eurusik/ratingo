import { type RuntimeFailureReason } from '../application/ports';
import {
  type ContainerDescription,
  type DataMount,
  type PortBinding,
  type Settings,
} from '../domain/container-plan';

import { DATA_DIR, INSIDE_PORT, VERSION_LABEL } from './ratingo-image';

const INSIDE_PORT_KEY = `${INSIDE_PORT}/tcp`;
const ASSIGNMENT = '=';
const PORT_BUSY_SIGNS = ['port is already allocated', 'address already in use'];
const DISK_FULL_SIGN = 'no space left on device';
const USAGE_HINT = /^(Run|See) 'docker .*--help'/;
const MISSING_OBJECT_SIGNS = ['no such object', 'no such container'];
const NO_PERMISSION_SIGN = 'permission denied';

export interface InspectedContainer {
  State?: { Running?: boolean };
  Image?: string;
  Config?: {
    Image?: string;
    Env?: string[] | null;
    Labels?: Record<string, string> | null;
  };
  HostConfig?: {
    PortBindings?: Record<string, Array<{ HostIp?: string; HostPort?: string }> | null> | null;
  };
  Mounts?: Array<{ Type?: string; Name?: string; Source?: string; Destination?: string }> | null;
}

const settingsIn = (environment: readonly string[]): Settings =>
  Object.fromEntries(
    environment.map((entry) => {
      const at = entry.indexOf(ASSIGNMENT);
      return at < 0 ? [entry, ''] : [entry.slice(0, at), entry.slice(at + 1)];
    }),
  );

const portOf = (inspected: InspectedContainer): PortBinding | null => {
  const binding = inspected.HostConfig?.PortBindings?.[INSIDE_PORT_KEY]?.[0];
  return binding?.HostPort
    ? { hostAddress: binding.HostIp || null, hostPort: binding.HostPort }
    : null;
};

const dataOf = (inspected: InspectedContainer): DataMount | null => {
  const mount = inspected.Mounts?.find((candidate) => candidate.Destination === DATA_DIR);
  if (!mount) return null;
  if (mount.Type === 'volume' && mount.Name) return { kind: 'volume', source: mount.Name };
  return mount.Source ? { kind: 'folder', source: mount.Source } : null;
};

export const describeInspected = (inspected: InspectedContainer): ContainerDescription => ({
  running: inspected.State?.Running === true,
  image: inspected.Config?.Image ?? '',
  imageId: inspected.Image ?? '',
  version: inspected.Config?.Labels?.[VERSION_LABEL]?.trim() || null,
  settings: settingsIn(inspected.Config?.Env ?? []),
  port: portOf(inspected),
  data: dataOf(inspected),
});

export const failureReasonIn = (dockerOutput: string): RuntimeFailureReason => {
  const output = dockerOutput.toLowerCase();
  if (PORT_BUSY_SIGNS.some((sign) => output.includes(sign))) return 'port-busy';
  if (output.includes(DISK_FULL_SIGN)) return 'disk-full';
  return 'other';
};

export const saysObjectIsMissing = (dockerOutput: string): boolean => {
  const output = dockerOutput.toLowerCase();
  return MISSING_OBJECT_SIGNS.some((sign) => output.includes(sign));
};

export const saysPermissionDenied = (dockerOutput: string): boolean =>
  dockerOutput.toLowerCase().includes(NO_PERMISSION_SIGN);

export const tellingLineOf = (output: string): string =>
  output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !USAGE_HINT.test(line))
    .pop() ?? '';
