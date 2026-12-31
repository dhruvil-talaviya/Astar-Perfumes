import dns from 'node:dns/promises';
import { AppError } from './AppError.js';
import { env } from '../config/env.js';

export const TRUSTED_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.in',
  'yahoo.co.in',
  'ymail.com',
  'outlook.com',
  'outlook.in',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
  'zohomail.in',
  'rediffmail.com',
  'aol.com'
]);

const TYPO_DOMAIN_SUGGESTIONS = {
  'gmial.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gnail.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outlook.co': 'outlook.com',
  'icloud.co': 'icloud.com'
};

async function resolveMxWithTimeout(domain, timeoutMs = 2500) {
  return Promise.race([
    dns.resolveMx(domain),
    new Promise((_, reject) => {
      const timer = setTimeout(() => {
        const err = new Error('DNS MX lookup timed out');
        err.code = 'ETIMEOUT';
        reject(err);
      }, timeoutMs);
      timer.unref?.();
    })
  ]);
}

export async function assertDeliverableEmail(rawEmail, { skipDnsInTest = true } = {}) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const atIndex = email.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === email.length - 1) {
    throw new AppError('Enter a valid email address (e.g. name@gmail.com)', 400, 'INVALID_EMAIL_FORMAT');
  }

  const localPart = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (!/^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$/i.test(localPart)) {
    throw new AppError('Enter a valid email address (e.g. name@gmail.com)', 400, 'INVALID_EMAIL_FORMAT');
  }

  if (TYPO_DOMAIN_SUGGESTIONS[domain]) {
    throw new AppError(
      `Invalid email domain "@${domain}". Did you mean @${TYPO_DOMAIN_SUGGESTIONS[domain]}?`,
      400,
      'INVALID_EMAIL_DOMAIN'
    );
  }

  if (domain.endsWith('.test') && env.NODE_ENV === 'test' && skipDnsInTest) {
    return email;
  }

  if (!TRUSTED_EMAIL_DOMAINS.has(domain)) {
    throw new AppError(
      'Please enter a valid email address using a recognized provider (like @gmail.com, @yahoo.com, or @outlook.com).',
      400,
      'INVALID_EMAIL_DOMAIN'
    );
  }

  if (env.NODE_ENV === 'test' && skipDnsInTest) {
    return email;
  }

  try {
    const mxRecords = await resolveMxWithTimeout(domain);
    if (!mxRecords || !mxRecords.length) {
      throw new AppError(
        'Please enter a valid email address (like @gmail.com).',
        400,
        'INVALID_EMAIL_DOMAIN'
      );
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (['ENOTFOUND', 'ENODATA', 'ESERVFAIL', 'EREFUSED'].includes(err?.code)) {
      throw new AppError(
        'Please enter a valid email address (like @gmail.com).',
        400,
        'INVALID_EMAIL_DOMAIN'
      );
    }
  }

  return email;
}
