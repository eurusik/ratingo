import { Inject, Injectable } from '@nestjs/common';

import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { type UpNextList } from '../domain/entities/up-next.entity';
import { buildUpNext } from '../domain/policies/up-next.policy';
import { type IUpNextReaderPort, UP_NEXT_READER_PORT } from '../domain/ports/up-next-reader.port';

@Injectable()
export class UpNextService {
  constructor(
    @Inject(UP_NEXT_READER_PORT)
    private readonly reader: IUpNextReaderPort,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async getUpNext(userId: string, limit: number): Promise<UpNextList> {
    const now = this.clock.now();
    const candidates = await this.reader.listCandidates(userId, now);
    return buildUpNext(candidates, now.getTime(), limit);
  }
}
