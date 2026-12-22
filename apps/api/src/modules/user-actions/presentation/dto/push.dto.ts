import { ApiProperty } from '@nestjs/swagger';

import {
  IsIn,
  IsString,
  IsTimeZone,
  Matches,
  MaxLength,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';

import {
  PUSH_LOCALES,
  type PushLocale,
} from '@/modules/user-actions/domain/push/push-device.entity';
import {
  isPushServiceEndpoint,
  isWebOrigin,
} from '@/modules/user-actions/domain/push/push-endpoint.policy';

const ENDPOINT_MAX_LENGTH = 2048;
const TIMEZONE_MAX_LENGTH = 64;
const ORIGIN_MAX_LENGTH = 255;
const P256DH_KEY = /^[A-Za-z0-9_-]{87}$/;
const AUTH_KEY = /^[A-Za-z0-9_-]{22}$/;

@ValidatorConstraint({ name: 'isPushServiceEndpoint' })
class PushServiceEndpointConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && isPushServiceEndpoint(value);
  }

  defaultMessage(): string {
    return 'endpoint must belong to a known push service';
  }
}

@ValidatorConstraint({ name: 'isWebOrigin' })
class WebOriginConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && isWebOrigin(value);
  }

  defaultMessage(): string {
    return 'origin must be a web origin without a path';
  }
}

export class PushConfigDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'VAPID public key, or null when this server does not send push',
  })
  publicKey: string | null;
}

export class RemovePushDeviceDto {
  @ApiProperty({ description: 'Endpoint of the browser push subscription' })
  @IsString()
  @MaxLength(ENDPOINT_MAX_LENGTH)
  @Validate(PushServiceEndpointConstraint)
  endpoint: string;
}

export class RegisterPushDeviceDto extends RemovePushDeviceDto {
  @ApiProperty({ description: 'Browser public key, base64url' })
  @Matches(P256DH_KEY)
  p256dh: string;

  @ApiProperty({ description: 'Browser auth secret, base64url' })
  @Matches(AUTH_KEY)
  auth: string;

  @ApiProperty({ example: 'https://ratingo.top', description: 'Origin the device subscribed on' })
  @MaxLength(ORIGIN_MAX_LENGTH)
  @Validate(WebOriginConstraint)
  origin: string;

  @ApiProperty({ example: 'Europe/Kyiv', description: 'IANA time zone, used for quiet hours' })
  @IsTimeZone()
  @MaxLength(TIMEZONE_MAX_LENGTH)
  timezone: string;

  @ApiProperty({ enum: PUSH_LOCALES, example: 'uk' })
  @IsIn(PUSH_LOCALES)
  locale: PushLocale;
}

export class PushDeviceResultDto {
  @ApiProperty({ example: true })
  success: boolean;
}
