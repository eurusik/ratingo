import { Controller, Get, Header, Param, Res } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import type { FastifyReply } from 'fastify';

import { NotFoundException } from '@/common/exceptions';
import { OwnImagesService } from '@/modules/fixes/application/services/own-images.service';

const READ_LIMIT = { default: { limit: 1200, ttl: 60_000 } };
const MISSING_FILE_CACHE = 'public, max-age=60';
const FILE_CACHE = 'public, max-age=31536000, immutable';

@ApiTags('Public: Media images')
@Controller('media-images')
export class MediaImagesController {
  constructor(private readonly ownImages: OwnImagesService) {}

  @Get(':size/:file')
  @Throttle(READ_LIMIT)
  @Header('Access-Control-Allow-Origin', '*')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'A poster or backdrop that moderators uploaded' })
  @ApiParam({ name: 'size', example: 'w342' })
  @ApiParam({ name: 'file', example: 'p550e8400e29b41d4a716446655440000.jpg' })
  @ApiOkResponse({ description: 'The picture', content: { 'image/jpeg': {} } })
  @ApiNotFoundResponse({ description: 'There is no such picture or size' })
  async read(
    @Param('size') size: string,
    @Param('file') file: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const picture = await this.ownImages.read(size, file);
    if (!picture) {
      reply.header('Cache-Control', MISSING_FILE_CACHE);
      throw new NotFoundException();
    }
    reply.header('Cache-Control', FILE_CACHE).type('image/jpeg').send(picture);
  }
}
