import {
  BadRequestException,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';
import {
  evaluatePasswordRules,
  isApiErrorCode,
  type ApiErrorCode,
  type ApiValidationIssue,
} from '@master-sheet/contracts';

export type ValidationPipeIssue = ApiValidationIssue;

function resolveConstraintCode(
  constraintName: string,
  contextCode?: string,
): ApiErrorCode {
  if (typeof contextCode === 'string' && isApiErrorCode(contextCode)) {
    return contextCode;
  }

  if (constraintName === 'whitelistValidation') {
    return 'UNKNOWN_PROPERTY';
  }

  return 'INVALID_VALUE';
}

function collectIssues(
  errors: ValidationError[],
  parentPath: Array<string | number> = [],
): { messages: string[]; issues: ValidationPipeIssue[] } {
  const messages: string[] = [];
  const issues: ValidationPipeIssue[] = [];

  for (const error of errors) {
    const path = [...parentPath, error.property];

    if (error.constraints) {
      for (const [constraintName, constraintMessage] of Object.entries(
        error.constraints,
      )) {
        messages.push(constraintMessage);

        const context = error.contexts?.[constraintName] as
          | { code?: string; passwordPolicy?: boolean }
          | undefined;

        if (context?.passwordPolicy && typeof error.value === 'string') {
          const failedRules = evaluatePasswordRules(error.value);

          if (failedRules.length > 0) {
            for (const ruleCode of failedRules) {
              issues.push({
                code: ruleCode,
                path,
                message: constraintMessage,
              });
            }
            continue;
          }
        }

        issues.push({
          code: resolveConstraintCode(constraintName, context?.code),
          path,
          message: constraintMessage,
        });
      }
    }

    if (error.children && error.children.length > 0) {
      const child = collectIssues(error.children, path);
      messages.push(...child.messages);
      issues.push(...child.issues);
    }
  }

  return { messages, issues };
}

export function createAppValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => {
      const { messages, issues } = collectIssues(errors);

      return new BadRequestException({
        statusCode: 400,
        message: messages,
        error: 'Bad Request',
        issues,
      });
    },
  });
}
