import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { MailModule } from './mail/mail.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TemplatesModule } from './templates/templates.module';
import { SheetsModule } from './sheets/sheets.module';
import { TagsModule } from './tags/tags.module';
import Joi from 'joi';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AppThrottlerGuard } from './common/throttler/app-throttler.guard';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
  resolveThrottleEnabled,
} from './common/throttler/throttle-policies';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'test', 'production')
          .default('development'),
        PORT: Joi.number().port().default(3000),
        DATABASE_URL: Joi.string().required(),
        JWT_SECRET: Joi.string().trim().min(1).required(),
        JWT_ACCESS_EXPIRES_IN: Joi.number()
          .integer()
          .positive()
          .default(15 * 60),
        JWT_REFRESH_EXPIRES_IN: Joi.number()
          .integer()
          .positive()
          .default(7 * 24 * 60 * 60),
        CORS_ORIGINS: Joi.string().default(
          'http://localhost:5173,http://127.0.0.1:5173,http://localhost:19006,http://localhost:8081,http://10.0.2.2:3000',
        ),
        AUTH_DEBUG_TOKENS: Joi.boolean()
          .truthy('true')
          .falsy('false')
          .default(false),
        TRUST_PROXY: Joi.alternatives()
          .try(
            Joi.boolean().truthy('true').falsy('false'),
            Joi.number().integer().min(0),
            Joi.string().trim().min(1),
          )
          .default(false),
        THROTTLE_ENABLED: Joi.boolean()
          .truthy('true')
          .falsy('false')
          .when('NODE_ENV', {
            is: 'production',
            then: Joi.valid(true).default(true),
            otherwise: Joi.optional(),
          }),
        THROTTLE_TTL_MS: Joi.number()
          .integer()
          .positive()
          .default(DEFAULT_THROTTLE_TTL_MS),
        THROTTLE_LIMIT: Joi.number()
          .integer()
          .positive()
          .default(DEFAULT_THROTTLE_LIMIT),
        SMTP_SERVICE: Joi.string().optional(),
        SMTP_HOST: Joi.string().optional(),
        SMTP_PORT: Joi.number().optional(),
        SMTP_USER: Joi.string().optional(),
        SMTP_PASSWORD: Joi.string().optional(),
        SMTP_SECURE: Joi.boolean().truthy('true').falsy('false').default(false),
      }),
    }),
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
                config.get<number>('THROTTLE_LIMIT') ?? DEFAULT_THROTTLE_LIMIT,
            },
          ],
        };
      },
    }),
    AuthModule,
    MailModule,
    PrismaModule,
    TemplatesModule,
    SheetsModule,
    TagsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
  ],
})
export class AppModule {}
