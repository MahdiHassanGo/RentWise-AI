import { z } from 'zod';

const COMMON_WEAK_PASSWORDS = new Set([
  'password1234',
  '123456789012',
  'qwertyuiop12',
  'rentwise1234',
  'admin1234567',
  'letmein12345',
  'welcome12345',
  'aaaaaaaaaaaa',
]);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Valid email address is required')
  .max(254, 'Email too long');

export const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine(
    (pwd) => !COMMON_WEAK_PASSWORDS.has(pwd.toLowerCase()),
    'Password is too common; choose a stronger passphrase',
  );

export const registerSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    displayName: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters')
      .max(60, 'Display name must be at most 60 characters'),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required').max(128),
    totpCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'TOTP code must be 6 digits')
      .optional(),
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(16).max(256),
  })
  .strict();

export const passwordResetRequestSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const passwordResetConfirmSchema = z
  .object({
    token: z.string().trim().min(16).max(256),
    newPassword: passwordSchema,
  })
  .strict();

export const deleteAccountSchema = z
  .object({
    password: z.string().min(1, 'Password is required for account deletion').max(128),
  })
  .strict();

export const mfaVerifySchema = z
  .object({
    totpCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'TOTP code must be 6 digits'),
  })
  .strict();
