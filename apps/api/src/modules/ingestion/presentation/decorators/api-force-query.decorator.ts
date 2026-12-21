import { ApiQuery } from '@nestjs/swagger';

export function ApiForceQuery(): MethodDecorator {
  return ApiQuery({
    name: 'force',
    required: false,
    type: String,
    description: 'Bypass daily deduplication (allows re-running within the same UTC day)',
  });
}
