import type { StaticImageData } from 'next/image';
import calmArt from './art/calm.svg';
import curiousArt from './art/curious.svg';
import grumpyArt from './art/grumpy.svg';
import sleepArt from './art/sleep.svg';

export type MascotPose = 'calm' | 'curious' | 'grumpy' | 'sleep';

export const MASCOT_ART: Record<MascotPose, StaticImageData> = {
  calm: calmArt as StaticImageData,
  curious: curiousArt as StaticImageData,
  grumpy: grumpyArt as StaticImageData,
  sleep: sleepArt as StaticImageData,
};
