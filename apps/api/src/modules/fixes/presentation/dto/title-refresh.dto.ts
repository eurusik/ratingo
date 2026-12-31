import { ApiProperty } from '@nestjs/swagger';

import { Matches } from 'class-validator';

import {
  TitleRefreshStatus,
  type TitleRefreshStatusType,
} from '@/modules/fixes/domain/constants/title-refresh.constants';

const REFRESH_ID = /^refresh_(movie|show)_\d{1,10}_\d{13}$/;
const REFRESH_ID_EXAMPLE = 'refresh_show_1396_1798718465000';

export class TitleRefreshParamsDto {
  @ApiProperty({ example: REFRESH_ID_EXAMPLE })
  @Matches(REFRESH_ID)
  refreshId!: string;
}

export class TitleRefreshDto {
  @ApiProperty({ example: REFRESH_ID_EXAMPLE })
  refreshId!: string;

  @ApiProperty({
    enum: TitleRefreshStatus,
    enumName: 'TitleRefreshStatus',
    description: 'not_on_source: TMDB no longer has the title, so nothing was changed',
  })
  status!: TitleRefreshStatusType;
}
