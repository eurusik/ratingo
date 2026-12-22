import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { PushDevicesService } from '@/modules/user-actions/application/push/push-devices.service';

import {
  PushConfigDto,
  PushDeviceResultDto,
  RegisterPushDeviceDto,
  RemovePushDeviceDto,
} from '../dto/push.dto';

@ApiTags('Me: Push')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me/push')
export class PushController {
  constructor(private readonly devices: PushDevicesService) {}

  @Get('config')
  @ApiOperation({ summary: 'Whether this server sends push, and its public key (auth: Bearer)' })
  @ApiOkResponse({ type: PushConfigDto })
  getConfig(): PushConfigDto {
    return { publicKey: this.devices.publicKey() };
  }

  @Put('device')
  @ApiOperation({ summary: 'Send push to this device, or refresh it (auth: Bearer)' })
  @ApiOkResponse({ type: PushDeviceResultDto })
  async register(
    @CurrentUser() user: { id: string; sessionId: string | null },
    @Body() { endpoint, p256dh, auth, origin, timezone, locale }: RegisterPushDeviceDto,
  ): Promise<PushDeviceResultDto> {
    await this.devices.register(user.id, user.sessionId, {
      endpoint,
      p256dh,
      auth,
      origin,
      timezone,
      locale,
    });
    return { success: true };
  }

  @Post('device/remove')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop sending push to this device (auth: Bearer)' })
  @ApiOkResponse({ type: PushDeviceResultDto })
  async remove(
    @CurrentUser() user: { id: string },
    @Body() { endpoint }: RemovePushDeviceDto,
  ): Promise<PushDeviceResultDto> {
    return { success: await this.devices.remove(user.id, endpoint) };
  }
}
