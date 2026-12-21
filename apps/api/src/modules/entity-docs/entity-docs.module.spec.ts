import { Global, Module, type Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { DATABASE_CONNECTION } from '@/database/database.module';

@Global()
@Module({
  providers: [{ provide: DATABASE_CONNECTION, useValue: {} }],
  exports: [DATABASE_CONNECTION],
})
class FakeDatabaseModule {}

interface LoadedModule {
  moduleClass: Type;
  jobClass: Type;
}

function loadFor(role: string): LoadedModule {
  process.env.APP_ROLE = role;
  let loaded: LoadedModule | null = null;
  jest.isolateModules(() => {
    loaded = {
      moduleClass: (jest.requireActual('./entity-docs.module') as { EntityDocsModule: Type })
        .EntityDocsModule,
      jobClass: (
        jest.requireActual('./application/services/entity-docs-eviction.job') as {
          EntityDocsEvictionJob: Type;
        }
      ).EntityDocsEvictionJob,
    };
  });
  return loaded as unknown as LoadedModule;
}

function isRegistered(resolve: () => unknown): boolean {
  try {
    return resolve() !== null;
  } catch {
    return false;
  }
}

describe('EntityDocsModule', () => {
  const previousRole = process.env.APP_ROLE;

  afterEach(() => {
    process.env.APP_ROLE = previousRole;
  });

  it.each([
    ['worker', true],
    ['all', true],
    ['api', false],
  ])('registers the eviction cron for role %s: %s', async (role, registered) => {
    const { moduleClass, jobClass } = loadFor(role);
    const moduleRef = await Test.createTestingModule({
      imports: [FakeDatabaseModule, moduleClass],
    }).compile();

    expect(isRegistered(() => moduleRef.get(jobClass, { strict: false }))).toBe(registered);
    await moduleRef.close();
  });
});
