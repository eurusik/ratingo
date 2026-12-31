import type { FastifyRequest } from 'fastify';

import { MAX_IMAGE_FILE_BYTES } from '@/modules/fixes/domain/constants/image.constants';
import {
  FixValueProblem,
  type FixValueProblemType,
} from '@/modules/fixes/domain/errors/fix.errors';

export type ImageFile =
  | { content: Buffer; problem: null }
  | { content: null; problem: FixValueProblemType; reason: string };

const TOO_LARGE_FILE_ERROR = 'FST_REQ_FILE_TOO_LARGE';

export async function readImageFile(request: FastifyRequest): Promise<ImageFile> {
  try {
    const part = await request.file({ limits: { fileSize: MAX_IMAGE_FILE_BYTES, files: 1 } });
    return part
      ? { content: await part.toBuffer(), problem: null }
      : { content: null, problem: FixValueProblem.NOT_IMAGE, reason: 'no file' };
  } catch (error) {
    const { code, message } = error as { code?: string; message: string };
    const isTooLarge = code === TOO_LARGE_FILE_ERROR;
    return {
      content: null,
      problem: isTooLarge ? FixValueProblem.FILE_TOO_LARGE : FixValueProblem.NOT_IMAGE,
      reason: message,
    };
  }
}
