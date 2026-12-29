import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ModerationRole } from '@/modules/shared/moderation-roles';

import { ModeratorJwtGuard } from './moderator-jwt.guard';
import { TeamManagerJwtGuard } from './team-manager-jwt.guard';

describe('moderation guards', () => {
  const findRole = jest.fn();
  const team = new ModeratorJwtGuard({ findRole, findAccess: jest.fn() });
  const managers = new TeamManagerJwtGuard({ findRole, findAccess: jest.fn() });
  const contextOf = (user?: { id: string; role: string }) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as unknown as ExecutionContext;
  const refused = { code: ErrorCode.MODERATION_ACCESS_REQUIRED, status: 403 };

  beforeEach(() => {
    findRole.mockReset();
    jest.spyOn(AuthGuard('jwt').prototype, 'canActivate').mockResolvedValue(true);
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    [ModerationRole.ADMIN, true, true],
    [ModerationRole.MODERATOR, true, false],
    [null, false, false],
  ])('role %s: moderates %s, manages the team %s', async (role, moderates, manages) => {
    findRole.mockResolvedValue(role);
    const enters = (guard: ModeratorJwtGuard) =>
      guard.canActivate(contextOf({ id: 'taras', role: 'user' })).catch(() => false);

    await expect(enters(team)).resolves.toBe(moderates);
    await expect(enters(managers)).resolves.toBe(manages);
  });

  it('asks for the role on every request and does not believe the token', async () => {
    const context = contextOf({ id: 'owner', role: 'admin' });
    findRole.mockResolvedValueOnce(ModerationRole.ADMIN).mockResolvedValueOnce(null);

    await expect(managers.canActivate(context)).resolves.toBe(true);
    await expect(managers.canActivate(context)).rejects.toMatchObject(refused);
    expect(findRole).toHaveBeenCalledWith('owner');
  });

  it('refuses a request without a person', async () => {
    await expect(team.canActivate(contextOf())).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('does not let anybody in when the role cannot be read', async () => {
    findRole.mockRejectedValue(new Error('no database'));
    await expect(team.canActivate(contextOf({ id: 'taras', role: 'user' }))).rejects.toThrow(
      'no database',
    );
  });
});
