import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { NotFoundException as AppNotFoundException } from '@/common/exceptions/not-found.exception';
import { CurrentUser } from '@/modules/auth/public';
import { OptionalJwtAuthGuard } from '@/modules/auth/public';
import { PublicUserMediaService } from '@/modules/users/application/public-user-media.service';
import { UserCardService } from '@/modules/users/application/user-card.service';
import { type ViewerContext } from '@/modules/users/application/user-profile-visibility.policy';
import { UsersService } from '@/modules/users/application/users.service';

import {
  PublicUserMediaListQueryDto,
  PaginatedPublicUserMediaResponseDto,
} from '../dto/public-user-media.dto';
import { type PublicUserProfileDto } from '../dto/public-user-profile.dto';
import { UserCardDto, UserCardQueryDto } from '../dto/user-card.dto';
import { toPaginatedPublicUserMediaResponseDto } from '../mappers/public-user-media-page.mapper';
import { toUserCardDto } from '../mappers/user-card.mapper';

/**
 * Exposes public user profile and list endpoints.
 */
@ApiTags('Public: Users')
@UseGuards(OptionalJwtAuthGuard)
@Controller('users')
export class PublicUsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly publicUserMediaService: PublicUserMediaService,
    private readonly userCardService: UserCardService,
  ) {}

  /**
   * Gets the short card about a person.
   *
   * @param {string} id - User UUID
   * @param {UserCardQueryDto} query - Optional title to report progress on
   * @param {ViewerContext} viewer - Optional viewer context (auth optional)
   * @returns {Promise<UserCardDto>} Card with existing data only
   * @throws {NotFoundException} When user is not found or profile is not visible
   */
  @ApiOperation({
    summary: 'Get the short card about a person (auth optional, privacy aware)',
    description:
      'Name, avatar, joined date, tracked shows and movies, and progress on mediaItemId. Counts and progress are null when the person hides their watch history.',
  })
  @ApiOkResponse({ type: UserCardDto })
  @ApiNotFoundResponse({ description: 'No such user, or the profile is private' })
  @Get(':id/card')
  async getCard(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: UserCardQueryDto,
    @CurrentUser() viewer?: ViewerContext,
  ): Promise<UserCardDto> {
    const card = await this.userCardService.getCard(id, viewer, query.mediaItemId);
    if (!card) {
      throw new AppNotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'User not found', { id });
    }

    return toUserCardDto(card);
  }

  /**
   * Gets public user profile by username.
   *
   * @param {string} username - Username
   * @param {ViewerContext} viewer - Optional viewer context (auth optional)
   * @returns {Promise<PublicUserProfileDto>} Public user profile
   * @throws {NotFoundException} When user is not found or profile is not visible
   */
  @ApiOperation({ summary: 'Get public user profile by username (auth optional, privacy aware)' })
  @Get(':username')
  async getPublicProfile(
    @Param('username') username: string,
    @CurrentUser() viewer?: ViewerContext,
  ): Promise<PublicUserProfileDto> {
    const profile = await this.usersService.getPublicProfileByUsername(username, viewer);
    if (!profile) {
      throw new NotFoundException('User not found');
    }
    return profile as PublicUserProfileDto;
  }

  /**
   * Gets public user ratings list.
   *
   * @param {string} username - Username
   * @param {ViewerContext} viewer - Optional viewer context (auth optional)
   * @param {PublicUserMediaListQueryDto} query - Pagination and sorting query
   * @returns {Promise<PaginatedPublicUserMediaResponseDto>} Paginated public ratings
   * @throws {NotFoundException} When user is not found
   */
  @ApiOperation({ summary: 'Get public user ratings (auth optional, privacy aware)' })
  @ApiOkResponse({ type: PaginatedPublicUserMediaResponseDto })
  @Get(':username/ratings')
  async getRatings(
    @Param('username') username: string,
    @CurrentUser() viewer?: ViewerContext,
    @Query() query?: PublicUserMediaListQueryDto,
  ): Promise<PaginatedPublicUserMediaResponseDto> {
    const result = await this.publicUserMediaService.getRatings(username, viewer, query);
    if (!result) throw new NotFoundException('User not found');

    return toPaginatedPublicUserMediaResponseDto(result, query);
  }

  /**
   * Gets public user watchlist.
   *
   * @param {string} username - Username
   * @param {ViewerContext} viewer - Optional viewer context (auth optional)
   * @param {PublicUserMediaListQueryDto} query - Pagination and sorting query
   * @returns {Promise<PaginatedPublicUserMediaResponseDto>} Paginated public watchlist
   * @throws {NotFoundException} When user is not found
   */
  @ApiOperation({ summary: 'Get public user watchlist (auth optional, privacy aware)' })
  @ApiOkResponse({ type: PaginatedPublicUserMediaResponseDto })
  @Get(':username/watchlist')
  async getWatchlist(
    @Param('username') username: string,
    @CurrentUser() viewer?: ViewerContext,
    @Query() query?: PublicUserMediaListQueryDto,
  ): Promise<PaginatedPublicUserMediaResponseDto> {
    const result = await this.publicUserMediaService.getWatchlist(username, viewer, query);
    if (!result) throw new NotFoundException('User not found');

    return toPaginatedPublicUserMediaResponseDto(result, query);
  }

  /**
   * Gets public user watch history.
   *
   * @param {string} username - Username
   * @param {ViewerContext} viewer - Optional viewer context (auth optional)
   * @param {PublicUserMediaListQueryDto} query - Pagination and sorting query
   * @returns {Promise<PaginatedPublicUserMediaResponseDto>} Paginated public watch history
   * @throws {NotFoundException} When user is not found
   */
  @ApiOperation({ summary: 'Get public user watch history (auth optional, privacy aware)' })
  @ApiOkResponse({ type: PaginatedPublicUserMediaResponseDto })
  @Get(':username/history')
  async getHistory(
    @Param('username') username: string,
    @CurrentUser() viewer?: ViewerContext,
    @Query() query?: PublicUserMediaListQueryDto,
  ): Promise<PaginatedPublicUserMediaResponseDto> {
    const result = await this.publicUserMediaService.getHistory(username, viewer, query);
    if (!result) throw new NotFoundException('User not found');

    return toPaginatedPublicUserMediaResponseDto(result, query);
  }
}
