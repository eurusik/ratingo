import { Controller, Get, INestApplication, Post } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerModule } from '@nestjs/throttler';

import * as request from 'supertest';

import { INTERNAL_API_HEADER } from '../request/internal-request';
import { buildThrottlerTiers, ThrottlerRealIpGuard } from './throttler-realip.guard';

/**
 * Exercises the production tiers + guard against real @nestjs/throttler semantics:
 * module-level skipIf is applied even when a route overrides that tier via @Throttle().
 */
@Controller('probe')
class ProbeController {
  @Post('auth')
  @Throttle({ auth: { limit: 3, ttl: 60000 } })
  authRoute() {
    return { ok: true };
  }

  @Post('auth-other')
  @Throttle({ auth: { limit: 3, ttl: 60000 } })
  otherAuthRoute() {
    return { ok: true };
  }

  @Post('refresh')
  @Throttle({ refresh: { limit: 2, ttl: 60000 } })
  refreshRoute() {
    return { ok: true };
  }

  // Previous (broken) pattern: overriding the 'default' tier on a mutation route
  @Post('legacy-default')
  @Throttle({ default: { limit: 1, ttl: 60000 } })
  legacyDefaultRoute() {
    return { ok: true };
  }

  @Post('plain')
  plainRoute() {
    return { ok: true };
  }

  @Get('read')
  readRoute() {
    return { ok: true };
  }
}

describe('Throttler tiers (real @nestjs/throttler semantics)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: buildThrottlerTiers(600) })],
      controllers: [ProbeController],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerRealIpGuard }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('applies the opted-in auth limit to a POST route (429 after the limit)', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 3; i++) {
      await request(server).post('/probe/auth').expect(201);
    }
    await request(server).post('/probe/auth').expect(429);
  });

  it('counts auth-tier routes separately', async () => {
    await request(app.getHttpServer()).post('/probe/auth-other').expect(201);
  });

  it('applies the refresh tier independently of the auth tier', async () => {
    const server = app.getHttpServer();
    await request(server).post('/probe/refresh').expect(201);
    await request(server).post('/probe/refresh').expect(201);
    await request(server).post('/probe/refresh').expect(429);
  });

  it('documents the bug: @Throttle({ default }) on a mutation route is ignored', async () => {
    const server = app.getHttpServer();
    await request(server).post('/probe/legacy-default').expect(201);
    await request(server).post('/probe/legacy-default').expect(201);
  });

  it('does not apply auth/refresh tiers to routes that did not opt in', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 5; i++) {
      await request(server).post('/probe/plain').expect(201);
    }
    await request(server).get('/probe/read').expect(200);
  });
});

describe('Throttler tiers for internal storefront requests', () => {
  const INTERNAL_SECRET = 'storefront-internal-secret-0123456789abcdef';
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: buildThrottlerTiers(2, INTERNAL_SECRET) })],
      controllers: [ProbeController],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerRealIpGuard }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('does not count reads that carry the internal secret against the per-IP limit', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 5; i++) {
      await request(server)
        .get('/probe/read')
        .set(INTERNAL_API_HEADER, INTERNAL_SECRET)
        .set('x-forwarded-for', '10.0.0.1')
        .expect(200);
    }
  });

  it('still limits reads with a wrong or missing secret', async () => {
    const server = app.getHttpServer();
    await request(server).get('/probe/read').set('x-forwarded-for', '10.0.0.2').expect(200);
    await request(server)
      .get('/probe/read')
      .set(INTERNAL_API_HEADER, 'wrong')
      .set('x-forwarded-for', '10.0.0.2')
      .expect(200);
    await request(server).get('/probe/read').set('x-forwarded-for', '10.0.0.2').expect(429);
  });

  it('keeps the auth tier for internal requests', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 3; i++) {
      await request(server)
        .post('/probe/auth')
        .set(INTERNAL_API_HEADER, INTERNAL_SECRET)
        .set('x-forwarded-for', '10.0.0.3')
        .expect(201);
    }
    await request(server)
      .post('/probe/auth')
      .set(INTERNAL_API_HEADER, INTERNAL_SECRET)
      .set('x-forwarded-for', '10.0.0.3')
      .expect(429);
  });
});
