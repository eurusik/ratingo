import { toAddressKey, type EpisodeAddress } from '../entities/episode-address.entity';

export function toTargetKey(mediaItemId: string, address: EpisodeAddress | null): string {
  return address === null ? `m:${mediaItemId}` : `e:${mediaItemId}:${toAddressKey(address)}`;
}
