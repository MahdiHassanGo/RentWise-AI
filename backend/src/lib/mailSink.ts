import { getEnv } from '../config/env';
import { logger } from './logger';

export interface OutboundEmailMessage {
  toEmail: string;
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET';
  token: string;
  createdAt: string;
}

const devInbox: OutboundEmailMessage[] = [];

export async function dispatchTransactionalEmail(msg: OutboundEmailMessage): Promise<void> {
  const env = getEnv();
  if (env.EMAIL_PROVIDER === 'disabled') {
    logger.info({ purpose: msg.purpose }, 'Transactional email skipped (EMAIL_PROVIDER=disabled)');
    return;
  }
  if (env.EMAIL_PROVIDER === 'webhook' && env.EMAIL_WEBHOOK_URL) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetch(env.EMAIL_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: msg.toEmail,
          purpose: msg.purpose,
          token: msg.token,
          createdAt: msg.createdAt,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        logger.warn({ status: res.status, purpose: msg.purpose }, 'Transactional email webhook failed');
      }
    } finally {
      clearTimeout(timeout);
    }
    return;
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('Dev mail sink cannot be used in production');
  }

  devInbox.unshift(msg);
  if (devInbox.length > 50) {
    devInbox.length = 50;
  }
}

export function emitDevMail(msg: OutboundEmailMessage): void {
  void dispatchTransactionalEmail(msg).catch((err) => {
    logger.warn({ err, purpose: msg.purpose }, 'Email dispatch failed');
  });
}

export function getLatestDevMail(
  toEmail: string,
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET',
): OutboundEmailMessage | undefined {
  if (process.env.NODE_ENV === 'production') return undefined;
  const normalized = toEmail.trim().toLowerCase();
  return devInbox.find((m) => m.toEmail === normalized && m.purpose === purpose);
}

export function clearDevMailSink(): void {
  devInbox.length = 0;
}
