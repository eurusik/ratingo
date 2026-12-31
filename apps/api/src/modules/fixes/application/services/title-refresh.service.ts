import { Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException } from '@/common/exceptions';
import {
  TitleRefreshStatus,
  type TitleRefreshStatusType,
} from '@/modules/fixes/domain/constants/title-refresh.constants';
import {
  type ITitleRefreshPort,
  TITLE_REFRESH_PORT,
} from '@/modules/fixes/domain/ports/title-refresh.port';
import {
  type ITitleRepository,
  TITLE_REPOSITORY,
} from '@/modules/fixes/domain/repositories/title.repository.interface';

export interface TitleRefresh {
  refreshId: string;
  status: TitleRefreshStatusType;
}

@Injectable()
export class TitleRefreshService {
  private readonly logger = new Logger(TitleRefreshService.name);

  constructor(
    @Inject(TITLE_REPOSITORY)
    private readonly titles: ITitleRepository,
    @Inject(TITLE_REFRESH_PORT)
    private readonly refreshes: ITitleRefreshPort,
  ) {}

  async start(mediaItemId: string, actorId: string): Promise<TitleRefresh> {
    const title = await this.titles.findReady(mediaItemId);
    if (!title) {
      throw new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Media not found', { mediaItemId });
    }
    const refreshId = await this.refreshes.start(title);
    this.logger.log({
      message: 'fixes.title_refresh.requested',
      mediaItemId,
      ...title,
      refreshId,
      actorId,
    });
    return { refreshId, status: TitleRefreshStatus.RUNNING };
  }

  async describe(refreshId: string): Promise<TitleRefresh> {
    const status = await this.refreshes.findStatus(refreshId);
    if (!status) {
      throw new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Refresh not found', {
        refreshId,
      });
    }
    return { refreshId, status };
  }
}
