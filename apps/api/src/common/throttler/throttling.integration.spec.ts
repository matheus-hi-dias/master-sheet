import { Controller, Get } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { AppController } from '../../app.controller';
import { AppService } from '../../app.service';
import { AuthController } from '../../auth/auth.controller';
import { AuthService } from '../../auth/auth.service';
import { APP_ENV_VALIDATION_SCHEMA } from '../env-validation';
import { configureTrustProxy } from '../trust-proxy';
import { AppThrottlerGuard } from './app-throttler.guard';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
  createThrottlerModuleOptions,
} from './throttle-policies';

const TEST_JWT_SECRET = 'integration-test-jwt-secret';

@Controller('test')
class GeneralTestController {
  @Get('general')
  general() {
    return { ok: true };
  }
}

async function createThrottledTestApp(options: {
  nodeEnv: 'test' | 'development';
  throttleEnabled?: boolean;
  throttleLimit?: number;
  throttleTtlMs?: number;
  trustProxy?: boolean | number | string;
}): Promise<{ app: NestExpressApplication; jwtService: JwtService }> {
  const { error, value: validatedEnv } = APP_ENV_VALIDATION_SCHEMA.validate({
    NODE_ENV: options.nodeEnv,
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/test_db',
    JWT_SECRET: TEST_JWT_SECRET,
    ...(options.throttleEnabled !== undefined
      ? { THROTTLE_ENABLED: options.throttleEnabled }
      : {}),
    THROTTLE_LIMIT: options.throttleLimit ?? DEFAULT_THROTTLE_LIMIT,
    THROTTLE_TTL_MS: options.throttleTtlMs ?? DEFAULT_THROTTLE_TTL_MS,
    TRUST_PROXY: options.trustProxy ?? false,
  });
  if (error) {
    throw error;
  }

  const authServiceMock = {
    login: jest.fn().mockResolvedValue({ payload: { access_token: 'tok' } }),
    requestPasswordReset: jest.fn().mockResolvedValue({ message: 'ok' }),
    confirmPasswordReset: jest.fn().mockResolvedValue({ message: 'ok' }),
  };

  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        ignoreEnvVars: true,
        load: [() => validatedEnv as Record<string, unknown>],
      }),
      JwtModule.register({ secret: TEST_JWT_SECRET }),
      ThrottlerModule.forRootAsync({
        inject: [ConfigService],
        useFactory: createThrottlerModuleOptions,
      }),
    ],
    controllers: [AppController, AuthController, GeneralTestController],
    providers: [
      AppService,
      { provide: AuthService, useValue: authServiceMock },
      { provide: APP_GUARD, useClass: AppThrottlerGuard },
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureTrustProxy(app, moduleRef.get(ConfigService));
  await app.init();

  return { app, jwtService: moduleRef.get(JwtService) };
}

describe('Throttling HTTP integration (real AppController & AuthController)', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('does not reduce general-route quota after exhausting strict auth limits and returns standard 429 JSON', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: true,
      throttleLimit: 6,
      throttleTtlMs: 60_000,
    });
    app = setup.app;
    const server = app.getHttpServer();

    for (let i = 0; i < 3; i += 1) {
      await request(server).post('/auth/password-reset/request').expect(201);
    }
    await request(server).post('/auth/password-reset/request').expect(429);

    for (let i = 0; i < 6; i += 1) {
      await request(server).get('/test/general').expect(200);
    }

    const blocked = await request(server).get('/test/general').expect(429);
    expect(blocked.body).toEqual({ statusCode: 429, message: 'Throttled' });
  });

  it('enforces real AuthController overrides and skips AppController GET /', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: true,
      throttleLimit: 20,
      throttleTtlMs: 60_000,
    });
    app = setup.app;
    const server = app.getHttpServer();

    for (let i = 0; i < 3; i += 1) {
      await request(server).post('/auth/password-reset/request').expect(201);
    }
    const resetBlocked = await request(server)
      .post('/auth/password-reset/request')
      .expect(429);
    expect(resetBlocked.body).toEqual({
      statusCode: 429,
      message: 'Throttled',
    });

    for (let i = 0; i < 5; i += 1) {
      await request(server).post('/auth/password-reset/confirm').expect(201);
    }
    await request(server).post('/auth/password-reset/confirm').expect(429);

    for (let i = 0; i < 10; i += 1) {
      await request(server).post('/auth/login').expect(201);
    }
    await request(server).post('/auth/login').expect(429);

    for (let i = 0; i < 10; i += 1) {
      await request(server).get('/').expect(200);
    }
  });

  it('gives distinct verified users on the same IP independent buckets and ignores forged tokens', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: true,
      throttleLimit: 6,
      throttleTtlMs: 60_000,
    });
    app = setup.app;
    const server = app.getHttpServer();

    const tokenA = await setup.jwtService.signAsync({
      sub: 'user-a',
      email: 'a@example.com',
      typ: 'access',
      jti: 'jti-a',
    });
    const tokenB = await setup.jwtService.signAsync({
      sub: 'user-b',
      email: 'b@example.com',
      typ: 'access',
      jti: 'jti-b',
    });
    const forgedToken = await new JwtService({
      secret: 'forged-secret',
    }).signAsync({
      sub: 'user-b',
      email: 'spoof@example.com',
      typ: 'access',
      jti: 'jti-forged',
    });

    for (const token of [tokenA, tokenB, forgedToken]) {
      for (let i = 0; i < 6; i += 1) {
        await request(server)
          .get('/test/general')
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
      }
      await request(server)
        .get('/test/general')
        .set('Authorization', `Bearer ${token}`)
        .expect(429);
    }
  });

  it('isolates X-Forwarded-For client IPs when trust proxy is configured', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: true,
      throttleLimit: 2,
      throttleTtlMs: 60_000,
      trustProxy: 1,
    });
    app = setup.app;
    const server = app.getHttpServer();

    for (const clientIp of ['203.0.113.10', '203.0.113.20']) {
      await request(server)
        .get('/test/general')
        .set('X-Forwarded-For', clientIp)
        .expect(200);
      await request(server)
        .get('/test/general')
        .set('X-Forwarded-For', clientIp)
        .expect(200);
      await request(server)
        .get('/test/general')
        .set('X-Forwarded-For', clientIp)
        .expect(429);
    }
  });

  it('skips rate limiting by default when NODE_ENV=test and THROTTLE_ENABLED is unset', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: undefined,
      throttleLimit: 2,
      throttleTtlMs: 60_000,
    });
    app = setup.app;
    const server = app.getHttpServer();

    for (let i = 0; i < 6; i += 1) {
      await request(server).post('/auth/password-reset/request').expect(201);
    }
  });
});
