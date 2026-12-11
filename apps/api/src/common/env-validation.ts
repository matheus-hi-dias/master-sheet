import Joi from 'joi';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
} from './throttler/throttle-policies';
import { isValidTrustProxyString } from './trust-proxy';

export const APP_ENV_VALIDATION_SCHEMA = Joi.object({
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
  AUTH_DEBUG_TOKENS: Joi.boolean().truthy('true').falsy('false').default(false),
  TRUST_PROXY: Joi.alternatives()
    .try(
      Joi.boolean().truthy('true').falsy('false'),
      Joi.number().integer().min(0),
      Joi.string()
        .trim()
        .custom((value: string, helpers) => {
          if (!isValidTrustProxyString(value)) {
            return helpers.error('any.invalid');
          }
          return value;
        }, 'Express trust proxy validation'),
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
  SMTP_FROM: Joi.string().optional(),
  APP_URL: Joi.string().optional(),
  FRONTEND_URL: Joi.string().optional(),
  EMAIL_VERIFY_URL: Joi.string().optional(),
  EMAIL_VERIFY_REDIRECT_BASE: Joi.string().optional(),
  PASSWORD_RESET_URL: Joi.string().optional(),
});
