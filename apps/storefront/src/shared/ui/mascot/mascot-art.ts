import type { StaticImageData } from 'next/image';
import calmArt from './art/calm.svg';
import curiousArt from './art/curious.svg';
import grumpyArt from './art/grumpy.svg';
import joyArt from './art/joy.svg';
import offlineArt from './art/offline.svg';
import sleepArt from './art/sleep.svg';
import waveArt from './art/wave.svg';

export type MascotPose = 'calm' | 'curious' | 'grumpy' | 'joy' | 'offline' | 'sleep' | 'wave';

export const MASCOT_ART: Record<MascotPose, StaticImageData> = {
  calm: calmArt as StaticImageData,
  curious: curiousArt as StaticImageData,
  grumpy: grumpyArt as StaticImageData,
  joy: joyArt as StaticImageData,
  offline: offlineArt as StaticImageData,
  sleep: sleepArt as StaticImageData,
  wave: waveArt as StaticImageData,
};
