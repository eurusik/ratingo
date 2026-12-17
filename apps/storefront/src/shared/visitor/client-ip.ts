import { CLIENT_IP_MAX_LENGTH, CLIENT_IP_SOURCE_HEADER } from './constants';

interface HeaderReader {
  get(name: string): string | null;
}

export function clientIpOf(headers: HeaderReader): string | null {
  const address = headers.get(CLIENT_IP_SOURCE_HEADER)?.trim();
  return address && address.length <= CLIENT_IP_MAX_LENGTH ? address : null;
}
