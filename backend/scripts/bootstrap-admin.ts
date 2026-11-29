import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getEnv } from '../src/config/env';
import { encryptSecret, hashPassword } from '../src/utils/crypto';
import { buildOtpAuthUri, generateBase32Secret } from '../src/utils/totp';

const bootstrapSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(12).max(128),
  displayName: z.string().trim().min(2).max(60).default('RentWise Admin'),
});

async function main(): Promise<void> {
  const env = getEnv();
  const parsed = bootstrapSchema.parse({
    email: process.env.BOOTSTRAP_ADMIN_EMAIL,
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    displayName: process.env.BOOTSTRAP_ADMIN_NAME ?? 'RentWise Admin',
  });

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (existing) {
      throw new Error(`Account already exists for ${parsed.email}; refusing overwrite.`);
    }

    const passwordHash = await hashPassword(parsed.password);
    const totpSecret = generateBase32Secret();
    const totpEncrypted = encryptSecret(totpSecret, env.ADMIN_MFA_ENCRYPTION_KEY);

    const admin = await prisma.user.create({
      data: {
        email: parsed.email,
        passwordHash,
        displayName: parsed.displayName,
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        totpSecretEncrypted: totpEncrypted,
        totpEnabled: true,
      },
    });

    console.warn(`Bootstrapped admin user id=${admin.id} email=${admin.email}`);
    console.warn(`Provision authenticator URI: ${buildOtpAuthUri(admin.email, totpSecret)}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Admin bootstrap failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
