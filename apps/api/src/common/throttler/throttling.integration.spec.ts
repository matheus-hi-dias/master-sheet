import { Controller, Get, Post } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { SkipThrottle, Throttle, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { AppThrottlerGuard } from './app-throttler.guard';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
  THROTTLE_POLICIES,
  resolveThrottleEnabled,
  resolveTrustProxySetting,
} from './throttle-policies';

const TEST_JWT_SECRET = 'integration-test-jwt-secret';

@Controller('test')
class ThrottlingTestController {
  @Get('general')
  general() {
    return { ok: true };
  }

  @Post('login')
  @Throttle(THROTTLE_POLICIES.login)
  login() {
    return { ok: true };
  }

  @Post('password-reset')
  @Throttle(THROTTLE_POLICIES.passwordResetRequest)
  passwordReset() {
    return { ok: true };
  }

  @Get('health')
  @SkipThrottle()
  health() {
    return 'ok';
  }
}

async function createThrottledTestApp(options: {
  nodeEnv: 'test' | 'development';
  throttleEnabled?: boolean;
  throttleLimit?: number;
  throttleTtlMs?: number;
  trustProxy?: boolean | number | string;
}): Promise<{ app: NestExpressApplication; jwtService: JwtService }> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        ignoreEnvVars: true,
        load: [
          () => ({
            NODE_ENV: options.nodeEnv,
            JWT_SECRET: TEST_JWT_SECRET,
            THROTTLE_ENABLED: options.throttleEnabled,
            THROTTLE_LIMIT: options.throttleLimit ?? DEFAULT_THROTTLE_LIMIT,
            THROTTLE_TTL_MS: options.throttleTtlMs ?? DEFAULT_THROTTLE_TTL_MS,
            TRUST_PROXY: options.trustProxy ?? false,
          }),
        ],
      }),
      JwtModule.register({ secret: TEST_JWT_SECRET }),
      ThrottlerModule.forRootAsync({
        inject: [ConfigService],
        useFactory: (config: ConfigService) => {
          const nodeEnv = config.get<string>('NODE_ENV') ?? 'development';
          const enabled = resolveThrottleEnabled(
            nodeEnv,
            config.get<boolean>('THROTTLE_ENABLED'),
          );

          return {
            errorMessage: 'Throttled',
            skipIf: () => !enabled,
            throttlers: [
              {
                name: 'default',
                ttl:
                  config.get<number>('THROTTLE_TTL_MS') ??
                  DEFAULT_THROTTLE_TTL_MS,
                limit:
                  config.get<number>('THROTTLE_LIMIT') ??
                  DEFAULT_THROTTLE_LIMIT,
              },
            ],
          };
        },
      }),
    ],
    controllers: [ThrottlingTestController],
    providers: [
      {
        provide: APP_GUARD,
        useClass: AppThrottlerGuard,
      },
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.set('trust proxy', resolveTrustProxySetting(options.trustProxy));
  await app.init();

  return {
    app,
    jwtService: moduleRef.get(JwtService),
  };
}

describe('Throttling HTTP integration', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('does not leak strict auth/password-reset limits onto general routes and returns standard 429 JSON', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: true,
      throttleLimit: 6,
      throttleTtlMs: 60_000,
    });
    app = setup.app;
    const server = app.getHttpServer();

    for (let i = 0; i < 6; i += 1) {
      await request(server).get('/test/general').expect(200);
    }

    const blocked = await request(server).get('/test/general').expect(429);
    expect(blocked.body).toEqual({
      statusCode: 429,
      message: 'Throttled',
    });
  });

  it('enforces per-route overrides on password-reset (3) and login (10), while skipping health', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: true,
      throttleLimit: 20,
      throttleTtlMs: 60_000,
    });
    app = setup.app;
    const server = app.getHttpServer();

    for (let i = 0; i < 3; i += 1) {
      await request(server).post('/test/password-reset').expect(201);
    }
    const resetBlocked = await request(server)
      .post('/test/password-reset')
      .expect(429);
    expect(resetBlocked.body).toEqual({
      statusCode: 429,
      message: 'Throttled',
    });

    for (let i = 0; i < 10; i += 1) {
      await request(server).post('/test/login').expect(201);
    }
    const loginBlocked = await request(server).post('/test/login').expect(429);
    expect(loginBlocked.body).toEqual({
      statusCode: 429,
      message: 'Throttled',
    });

    for (let i = 0; i < 10; i += 1) {
      await request(server).get('/test/health').expect(200);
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

    for (let i = 0; i < 6; i += 1) {
      await request(server)
        .get('/test/general')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);
    }
    await request(server)
      .get('/test/general')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(429);

    for (let i = 0; i < 6; i += 1) {
      await request(server)
        .get('/test/general')
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(200);
    }
    await request(server)
      .get('/test/general')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(429);

    // Forged Bearer token falls back to the IP bucket instead of using user-b.
    for (let i = 0; i < 6; i += 1) {
      await request(server)
        .get('/test/general')
        .set('Authorization', `Bearer ${forgedToken}`)
        .expect(200);
    }
    await request(server)
      .get('/test/general')
      .set('Authorization', `Bearer ${forgedToken}`)
      .expect(429);
  });

  it('isolates X-Forwarded-For client IPs when trust proxy is enabled', async () => {
    const setup = await createThrottledTestApp({
      nodeEnv: 'test',
      throttleEnabled: true,
      throttleLimit: 2,
      throttleTtlMs: 60_000,
      trustProxy: 1,
    });
    app = setup.app;
    const server = app.getHttpServer();

    await request(server)
      .get('/test/general')
      .set('X-Forwarded-For', '203.0.113.10')
      .expect(200);
    await request(server)
      .get('/test/general')
      .set('X-Forwarded-For', '203.0.113.10')
      .expect(200);
    await request(server)
      .get('/test/general')
      .set('X-Forwarded-For', '203.0.113.10')
      .expect(429);

    await request(server)
      .get('/test/general')
      .set('X-Forwarded-For', '203.0.113.20')
      .expect(200);
    await request(server)
      .get('/test/general')
      .set('X-Forwarded-For', '203.0.113.20')
      .expect(200);
    await request(server)
      .get('/test/general')
      .set('X-Forwarded-For', '203.0.113.20')
      .expect(429);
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
      await request(server).post('/test/password-reset').expect(201);
    }
  });
});
