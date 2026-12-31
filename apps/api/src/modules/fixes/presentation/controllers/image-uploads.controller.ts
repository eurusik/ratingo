import {
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import type { FastifyRequest } from 'fastify';

import { CurrentUser } from '@/modules/auth/public';
import { ImageUploadsService } from '@/modules/fixes/application/services/image-uploads.service';

import { TitleImagesQueryDto, UploadedImageDto } from '../dto';
import { ModeratorJwtGuard } from '../guards/moderator-jwt.guard';
import { toUploadedImageDto } from '../mappers/moderation-response.mapper';
import { readImageFile } from '../uploads/read-image-file';

const UPLOAD_LIMIT = { strict: { limit: 10, ttl: 60_000 } };

@ApiTags('Moderation')
@ApiBearerAuth()
@ApiForbiddenResponse({
  description: 'MODERATION_ACCESS_REQUIRED when the person is not a moderator (any more)',
})
@UseGuards(ModeratorJwtGuard)
@Controller('moderation')
export class ImageUploadsController {
  constructor(private readonly uploads: ImageUploadsService) {}

  @Post('titles/:mediaItemId/images')
  @HttpCode(HttpStatus.OK)
  @Throttle(UPLOAD_LIMIT)
  @ApiOperation({
    summary: 'Upload a poster or a backdrop to choose from',
    description:
      'Shows nothing on the site yet: publish the path of the answer as a fix. The same file gives the same path.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkResponse({ type: UploadedImageDto })
  @ApiBadRequestResponse({
    description:
      'INVALID_FIX_VALUE with a problem in details: not_image, unsupported_format, file_too_large, too_small or wrong_shape',
  })
  @ApiUnprocessableEntityResponse({
    description: 'FEATURE_DISABLED when this server has nowhere to keep pictures',
  })
  async upload(
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Query() { kind }: TitleImagesQueryDto,
    @Req() request: FastifyRequest,
    @CurrentUser() user: { id: string },
  ): Promise<UploadedImageDto> {
    const file = await readImageFile(request);
    if (file.problem !== null) {
      throw this.uploads.refuse({ mediaItemId, kind }, file.problem, { reason: file.reason });
    }
    return toUploadedImageDto(
      kind,
      await this.uploads.upload({ mediaItemId, kind, file: file.content, actorId: user.id }),
    );
  }
}
