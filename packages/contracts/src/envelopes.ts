import { z } from 'zod';
import { apiValidationIssueSchema } from './api-errors';
import {
  sheetComputedSchema,
  sheetDataSchema,
  sheetSummarySchema,
  tagFilterModeSchema,
  tagSchema,
  tagScopeSchema,
} from './sheet';
import { templateStructureSchema } from './template';

export const authorSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string().nullable(),
});

export type AuthorSummary = z.infer<typeof authorSummarySchema>;

export const templateTagSchema = tagSchema;

export const templateSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  structure: templateStructureSchema,
  system: z.string(),
  version: z.number().int(),
  isPublic: z.boolean(),
  isOfficial: z.boolean(),
  forkedFromId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  authorId: z.string().uuid(),
  author: authorSummarySchema.nullable(),
  tags: z.array(templateTagSchema),
});

export type TemplateSummary = z.infer<typeof templateSummarySchema>;

export const upsertTemplatePayloadSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  structure: templateStructureSchema,
  system: z.string().max(64).optional(),
  version: z.number().int().min(1).optional(),
  isPublic: z.boolean().optional(),
  tags: z.array(z.string().max(32)).max(20).optional(),
});

export type UpsertTemplatePayload = z.infer<typeof upsertTemplatePayloadSchema>;

export const paginatedMetaSchema = z.object({
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  totalPages: z.number().int().nonnegative(),
});

export type PaginatedMeta = z.infer<typeof paginatedMetaSchema>;

export const paginatedResultSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    data: z.array(item),
    meta: paginatedMetaSchema,
  });

export type PaginatedResult<T> = {
  data: T[];
  meta: PaginatedMeta;
};

export const createSheetPayloadSchema = z.object({
  templateId: z.string().uuid(),
  character: z.string().min(1).max(120),
  data: sheetDataSchema.optional(),
  tags: z.array(z.string().max(32)).max(20).optional(),
});

export type CreateSheetPayload = z.infer<typeof createSheetPayloadSchema>;

export const updateSheetPayloadSchema = z.object({
  character: z.string().min(1).max(120).optional(),
  data: sheetDataSchema.optional(),
  tags: z.array(z.string().max(32)).max(20).optional(),
});

export type UpdateSheetPayload = z.infer<typeof updateSheetPayloadSchema>;

export const listSheetsQuerySchema = z.object({
  search: z.string().max(120).optional(),
  templateId: z.string().uuid().optional(),
  tags: z.array(z.string().max(32)).max(20).optional(),
  tagMode: tagFilterModeSchema.optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export type ListSheetsQuery = z.infer<typeof listSheetsQuerySchema>;

export const listTagsQuerySchema = z.object({
  scope: tagScopeSchema,
  search: z.string().max(32).optional(),
});

export type ListTagsQuery = z.infer<typeof listTagsQuerySchema>;

export const sheetDetailSchema = sheetSummarySchema.extend({
  computed: sheetComputedSchema,
  template: z.object({
    id: z.string().uuid(),
    name: z.string(),
    system: z.string(),
    version: z.number().int(),
    structure: templateStructureSchema,
  }),
});

export type SheetDetail = z.infer<typeof sheetDetailSchema>;

export const authUserResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().nullable().optional(),
  emailVerified: z.boolean().optional(),
});

export type AuthUserResponse = z.infer<typeof authUserResponseSchema>;

export const authSessionResponseSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string().optional(),
  user: authUserResponseSchema,
});

export type AuthSessionResponse = z.infer<typeof authSessionResponseSchema>;

export const clientPlatformSchema = z.enum(['web', 'mobile']);

export type ClientPlatform = z.infer<typeof clientPlatformSchema>;

export const loginPayloadSchema = z.object({
  email: z.string(),
  password: z.string(),
});

export type LoginPayload = z.infer<typeof loginPayloadSchema>;

export const registerPayloadSchema = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
});

export type RegisterPayload = z.infer<typeof registerPayloadSchema>;

export const refreshPayloadSchema = z.object({
  refreshToken: z.string().optional(),
});

export type RefreshPayload = z.infer<typeof refreshPayloadSchema>;

export const logoutPayloadSchema = z.object({
  refreshToken: z.string().optional(),
});

export type LogoutPayload = z.infer<typeof logoutPayloadSchema>;

export const resendVerificationPayloadSchema = z.object({
  email: z.string(),
});

export type ResendVerificationPayload = z.infer<
  typeof resendVerificationPayloadSchema
>;

export const verifyEmailPayloadSchema = z.object({
  token: z.string(),
});

export type VerifyEmailPayload = z.infer<typeof verifyEmailPayloadSchema>;

export const authRegisterResponseSchema = z.object({
  user: authUserResponseSchema,
  email_verification_required: z.boolean().optional(),
  verification_token: z.string().optional(),
});

export type AuthRegisterResponse = z.infer<typeof authRegisterResponseSchema>;

export const activeUserResponseSchema = z.object({
  userId: z.string(),
  email: z.string(),
  jti: z.string().optional(),
});

export type ActiveUserResponse = z.infer<typeof activeUserResponseSchema>;

export const messageResponseSchema = z.object({
  message: z.string(),
  status: z.string().optional(),
});

export type MessageResponse = z.infer<typeof messageResponseSchema>;

export const apiErrorEnvelopeSchema = z.object({
  statusCode: z.number().int().optional(),
  message: z.union([z.string(), z.array(z.string())]),
  error: z.string().optional(),
  issues: z.array(apiValidationIssueSchema).optional(),
});

export type ApiErrorEnvelope = z.infer<typeof apiErrorEnvelopeSchema>;
