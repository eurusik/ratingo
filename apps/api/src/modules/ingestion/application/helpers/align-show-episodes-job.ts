import { buildEpisodeAlignmentJobId } from '@/modules/ingestion/domain/job-ids';
import {
  ALIGN_SHOW_EPISODES_JOB_PRIORITY,
  IngestionJob,
} from '@/modules/ingestion/ingestion.constants';
import { type AlignShowEpisodesJobData } from '@/modules/shared/contracts';

export function alignShowEpisodesJob(showId: string, tmdbId: number, day: string) {
  return {
    name: IngestionJob.ALIGN_SHOW_EPISODES_ITEM,
    data: { showId, tmdbId } satisfies AlignShowEpisodesJobData,
    opts: {
      jobId: buildEpisodeAlignmentJobId(showId, day),
      priority: ALIGN_SHOW_EPISODES_JOB_PRIORITY,
    },
  };
}
