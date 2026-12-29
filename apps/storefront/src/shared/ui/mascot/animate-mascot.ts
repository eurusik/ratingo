import type { CreateActor } from './engine/mascot-actor';
import type { MascotStage } from './engine/start-performance';
import { MASCOT_ART, type MascotPose } from './mascot-art';

const ACTOR_LOADERS: Record<MascotPose, () => Promise<CreateActor>> = {
  box: () => import('./poses/box/box-mascot').then(({ createBoxMascot }) => createBoxMascot),
  calm: () => import('./poses/calm/calm-mascot').then(({ createCalmMascot }) => createCalmMascot),
  count: () =>
    import('./poses/count/count-mascot').then(({ createCountingMascot }) => createCountingMascot),
  curious: () =>
    import('./poses/curious/curious-mascot').then(({ createCuriousMascot }) => createCuriousMascot),
  dream: () =>
    import('./poses/dream/dream-mascot').then(({ createDreamingMascot }) => createDreamingMascot),
  grumpy: () =>
    import('./poses/grumpy/grumpy-mascot').then(({ createGrumpyMascot }) => createGrumpyMascot),
  hurry: () =>
    import('./poses/hurry/hurry-mascot').then(({ createHurryingMascot }) => createHurryingMascot),
  joy: () => import('./poses/joy/joy-mascot').then(({ createJoyfulMascot }) => createJoyfulMascot),
  offline: () =>
    import('./poses/offline/offline-mascot').then(({ createOfflineMascot }) => createOfflineMascot),
  plane: () =>
    import('./poses/plane/plane-mascot').then(({ createPlaneMascot }) => createPlaneMascot),
  search: () =>
    import('./poses/search/search-mascot').then(({ createSearchMascot }) => createSearchMascot),
  sleep: () =>
    import('./poses/sleep/sleep-mascot').then(({ createSleepingMascot }) => createSleepingMascot),
  stamp: () =>
    import('./poses/stamp/stamp-mascot').then(({ createStampMascot }) => createStampMascot),
  star: () => import('./poses/star/star-mascot').then(({ createStarMascot }) => createStarMascot),
  wave: () =>
    import('./poses/wave/wave-mascot').then(({ createWavingMascot }) => createWavingMascot),
  write: () =>
    import('./poses/write/write-mascot').then(({ createWritingMascot }) => createWritingMascot),
};

async function loadMarkup(pose: MascotPose, signal: AbortSignal): Promise<string> {
  const response = await fetch(MASCOT_ART[pose].src, { signal });
  if (!response.ok) throw new Error(`Mascot art responded with ${response.status}`);
  return response.text();
}

export async function animateMascot(
  stage: MascotStage,
  pose: MascotPose,
  signal: AbortSignal,
): Promise<void> {
  const [createActor, markup, { startPerformance }] = await Promise.all([
    ACTOR_LOADERS[pose](),
    loadMarkup(pose, signal),
    import('./engine/start-performance'),
  ]);
  if (signal.aborted) return;
  const stopPerformance = startPerformance(stage, markup, createActor);
  signal.addEventListener('abort', stopPerformance, { once: true });
}
