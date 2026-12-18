import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';

import { EvaluationRetentionJobs } from './evaluation-retention.jobs';

@Injectable()
export class EvaluationRetentionStarter implements OnApplicationBootstrap {
  constructor(private readonly jobs: EvaluationRetentionJobs) {}

  onApplicationBootstrap(): Promise<void> {
    return this.jobs.queueOnStart();
  }
}
