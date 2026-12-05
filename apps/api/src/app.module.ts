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
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { APP_ENV_VALIDATION_SCHEMA } from './common/env-validation';
import { AppThrottlerGuard } from './common/throttler/app-throttler.guard';
import { createThrottlerModuleOptions } from './common/throttler/throttle-policies';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: APP_ENV_VALIDATION_SCHEMA,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createThrottlerModuleOptions,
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
