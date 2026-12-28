import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser, JwtAuthGuard } from '@/modules/auth/public';
import { ViewingsService } from '@/modules/user-media/application/viewings.service';

import { AddViewingDto, ChangeViewingDateDto, TitleViewingsDto } from '../dto/viewings.dto';

@ApiTags('Me: Viewings')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Unauthorized' })
@UseGuards(JwtAuthGuard)
@Controller('user-media/:mediaItemId/viewings')
export class ViewingsController {
  constructor(private readonly viewingsService: ViewingsService) {}

  @ApiOperation({ summary: 'My viewings of a title, newest first (auth: Bearer)' })
  @ApiOkResponse({ type: TitleViewingsDto })
  @Get()
  async list(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
  ): Promise<TitleViewingsDto> {
    return { viewings: await this.viewingsService.listForTitle(user.id, mediaItemId) };
  }

  @ApiOperation({
    summary: 'Add a viewing of a title that is already watched (auth: Bearer)',
    description:
      'The client creates the viewing id, so repeating the request adds nothing. Without a date the movie was watched again just now, and it leaves the saved lists. With a date the saved lists stay as they are; a show takes only this form, because it is watched again through its rewatches.',
  })
  @ApiOkResponse({ type: TitleViewingsDto })
  @ApiBadRequestResponse({ description: 'The date is not possible, or a show has no date' })
  @ApiConflictResponse({ description: 'The title is not watched yet, or the id is already used' })
  @Throttle({ strict: { limit: 10, ttl: 60000 } })
  @Put(':viewingId')
  async add(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Param('viewingId', ParseUUIDPipe) viewingId: string,
    @Body() { watchedAt, dateKnown = true }: AddViewingDto,
  ): Promise<TitleViewingsDto> {
    const viewing = { userId: user.id, mediaItemId, viewingId };
    return {
      viewings:
        watchedAt === undefined
          ? await this.viewingsService.watchAgain(viewing)
          : await this.viewingsService.addPast(viewing, Date.parse(watchedAt), dateKnown),
    };
  }

  @ApiOperation({ summary: 'Change the date of a finished viewing (auth: Bearer)' })
  @ApiOkResponse({ type: TitleViewingsDto })
  @ApiBadRequestResponse({ description: 'The date is not possible' })
  @ApiNotFoundResponse({ description: 'Viewing not found' })
  @Throttle({ strict: { limit: 10, ttl: 60000 } })
  @Patch(':viewingId')
  async changeDate(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Param('viewingId', ParseUUIDPipe) viewingId: string,
    @Body() body: ChangeViewingDateDto,
  ): Promise<TitleViewingsDto> {
    return {
      viewings: await this.viewingsService.changeDate(
        { userId: user.id, mediaItemId, viewingId },
        Date.parse(body.watchedAt),
      ),
    };
  }

  @ApiOperation({
    summary: 'Delete one viewing of a title (auth: Bearer)',
    description: 'Deleting a viewing that is already gone succeeds.',
  })
  @ApiOkResponse({ type: TitleViewingsDto })
  @ApiConflictResponse({
    description: 'It is the only viewing of the movie, or the first one of the show',
  })
  @Throttle({ strict: { limit: 10, ttl: 60000 } })
  @Delete(':viewingId')
  async remove(
    @CurrentUser() user: { id: string },
    @Param('mediaItemId', ParseUUIDPipe) mediaItemId: string,
    @Param('viewingId', ParseUUIDPipe) viewingId: string,
  ): Promise<TitleViewingsDto> {
    return {
      viewings: await this.viewingsService.remove({ userId: user.id, mediaItemId, viewingId }),
    };
  }
}
