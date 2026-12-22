import { Injectable, Inject } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';

import { ExtractJwt, Strategy } from 'passport-jwt';

import authConfig from '@/config/auth.config';

/**
 * JWT strategy for access tokens.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(authConfig.KEY)
    private readonly config: ConfigType<typeof authConfig>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.accessTokenSecret,
    });
  }

  /**
   * Validates JWT payload and maps to request user.
   *
   * @param {{ sub: string; email: string; role: string; sid?: string }} payload - Decoded JWT payload
   * @returns {{ id: string; email: string; role: string; sessionId: string | null }} Payload as request user object
   */
  validate(payload: { sub: string; email: string; role: string; sid?: string }) {
    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      sessionId: payload.sid ?? null,
    };
  }
}
