import { z } from 'zod';
import {
  PASSWORD_MIN_LENGTH,
  passwordMessageKey,
  passwordPolicySchema,
} from '@master-sheet/contracts';

export const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'O e-mail é obrigatório')
    .email('Formato de e-mail inválido'),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, passwordMessageKey('MIN_LENGTH')),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const registerSchema = loginSchema
  .extend({
    name: z.string().min(3, 'O nome deve ter no mínimo 3 caracteres'),
    confirmPassword: z.string().min(1, 'A confirmação de senha é obrigatória'),
    password: passwordPolicySchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'As senhas não coincidem',
    path: ['confirmPassword'],
  });

export type RegisterFormData = z.infer<typeof registerSchema>;
