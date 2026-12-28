import { registerAs } from '@nestjs/config';

const FIXES_APPLY_ENABLED_ENV = 'FIXES_APPLY_ENABLED';

export interface FixesConfig {
  keepsOurTexts: boolean;
}

export function resolveFixesConfig(env: NodeJS.ProcessEnv): FixesConfig {
  return { keepsOurTexts: env[FIXES_APPLY_ENABLED_ENV]?.trim().toLowerCase() !== 'false' };
}

export default registerAs('fixes', (): FixesConfig => resolveFixesConfig(process.env));
