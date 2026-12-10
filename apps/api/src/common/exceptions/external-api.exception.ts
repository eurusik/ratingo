import { HttpStatus } from '@nestjs/common';

import { ErrorCode } from '../enums/error-code.enum';
import { type HttpError } from '../http/resilient-http.client';

import { AppException } from './app.exception';

/**
 * Exception for external API errors (502/503).
 */
export class ExternalApiException extends AppException {
  constructor(
    code: ErrorCode = ErrorCode.EXTERNAL_API_ERROR,
    message: string = 'External API error',
    details?: Record<string, unknown>,
  ) {
    super(code, message, HttpStatus.BAD_GATEWAY, details);
  }

  get upstreamStatus(): number | undefined {
    const statusCode = this.details?.statusCode;
    return typeof statusCode === 'number' ? statusCode : undefined;
  }

  isRateLimited(): boolean {
    return this.upstreamStatus === HttpStatus.TOO_MANY_REQUESTS;
  }

  get retryAfterMs(): number | null {
    const retryAfterMs = this.details?.retryAfterMs;
    return typeof retryAfterMs === 'number' ? retryAfterMs : null;
  }
}

/**
 * Exception for TMDB API errors.
 */
export class TmdbApiException extends ExternalApiException {
  constructor(message: string, statusCode?: number, retryAfterMs?: number | null) {
    super(ErrorCode.TMDB_API_ERROR, `TMDB API: ${message}`, {
      statusCode,
      ...(retryAfterMs != null && { retryAfterMs }),
    });
  }

  static fromHttpError(error: HttpError): TmdbApiException {
    return new TmdbApiException(error.message, error.status, error.retryAfterMs);
  }
}

/**
 * Exception for Trakt API errors.
 */
export class TraktApiException extends ExternalApiException {
  constructor(message: string, statusCode?: number) {
    super(ErrorCode.TRAKT_API_ERROR, `Trakt API: ${message}`, { statusCode });
  }
}

/**
 * Exception for OMDb API errors.
 */
export class OmdbApiException extends ExternalApiException {
  constructor(message: string, statusCode?: number) {
    super(ErrorCode.OMDB_API_ERROR, `OMDb API: ${message}`, { statusCode });
  }
}

/**
 * Exception for MDBList API errors.
 */
export class MdblistApiException extends ExternalApiException {
  constructor(message: string, statusCode?: number) {
    super(ErrorCode.MDBLIST_API_ERROR, `MDBList API: ${message}`, { statusCode });
  }
}

/**
 * Exception for TVMaze API errors.
 */
