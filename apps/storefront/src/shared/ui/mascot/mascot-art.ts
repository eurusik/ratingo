import type { StaticImageData } from 'next/image';
import boxArt from './art/box.svg';
import calmArt from './art/calm.svg';
import countArt from './art/count.svg';
import curiousArt from './art/curious.svg';
import dreamArt from './art/dream.svg';
import grumpyArt from './art/grumpy.svg';
import hurryArt from './art/hurry.svg';
import joyArt from './art/joy.svg';
import offlineArt from './art/offline.svg';
import planeArt from './art/plane.svg';
import searchArt from './art/search.svg';
import sleepArt from './art/sleep.svg';
import stampArt from './art/stamp.svg';
import starArt from './art/star.svg';
import waveArt from './art/wave.svg';
import writeArt from './art/write.svg';

export type MascotPose =
  | 'box'
  | 'calm'
  | 'count'
  | 'curious'
  | 'dream'
  | 'grumpy'
  | 'hurry'
  | 'joy'
  | 'offline'
  | 'plane'
  | 'search'
  | 'sleep'
  | 'stamp'
  | 'star'
  | 'wave'
  | 'write';

export const MASCOT_ART: Record<MascotPose, StaticImageData> = {
  box: boxArt as StaticImageData,
  calm: calmArt as StaticImageData,
  count: countArt as StaticImageData,
  curious: curiousArt as StaticImageData,
  dream: dreamArt as StaticImageData,
  grumpy: grumpyArt as StaticImageData,
  hurry: hurryArt as StaticImageData,
  joy: joyArt as StaticImageData,
  offline: offlineArt as StaticImageData,
  plane: planeArt as StaticImageData,
  search: searchArt as StaticImageData,
  sleep: sleepArt as StaticImageData,
  stamp: stampArt as StaticImageData,
  star: starArt as StaticImageData,
  wave: waveArt as StaticImageData,
  write: writeArt as StaticImageData,
};
