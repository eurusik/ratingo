import {
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions';
import {
  ModerationAction,
  type ModerationActionType,
} from '@/modules/fixes/domain/constants/moderation.constants';
import { canModerate } from '@/modules/fixes/domain/policies/moderation-access.policy';
import { MODERATION_ROLES_PORT, type ModerationRolesPort } from '@/modules/shared/moderation-roles';

@Injectable()
export class ModeratorJwtGuard extends AuthGuard('jwt') implements CanActivate {
  protected readonly action: ModerationActionType = ModerationAction.PUBLISH_DIRECTLY;

  constructor(
    @Inject(MODERATION_ROLES_PORT)
    private readonly roles: ModerationRolesPort,
  ) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const isAuthenticated = await super.canActivate(context);
    const { user } = context.switchToHttp().getRequest<{ user?: { id: string } }>();
    if (!isAuthenticated || !user) throw new UnauthorizedException();

    const role = await this.roles.findRole(user.id);
    if (!canModerate(role, this.action)) {
      throw new AppException(
        ErrorCode.MODERATION_ACCESS_REQUIRED,
        'The role of this person does not allow it',
        HttpStatus.FORBIDDEN,
      );
    }
    return true;
  }
}
