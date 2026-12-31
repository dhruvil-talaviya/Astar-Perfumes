export const STRICT_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const INDIAN_PINCODE_REGEX = /^[1-9][0-9]{5}$/;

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

const EMAIL_TYPO_SUGGESTIONS: Record<string, string> = {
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
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'icloud.co': 'icloud.com'
};

export function isValidStrictEmail(value: string): boolean {
  const clean = String(value || '').trim().toLowerCase();
  if (!STRICT_EMAIL_REGEX.test(clean) || clean.includes('..')) return false;
  const domain = clean.split('@')[1] || '';
  return TRUSTED_EMAIL_DOMAINS.has(domain);
}

export function getEmailError(value: string): string {
  const clean = String(value || '').trim().toLowerCase();
  if (!clean) return 'Email address is required';
  if (!STRICT_EMAIL_REGEX.test(clean) || clean.includes('..')) {
    return 'Enter a valid email ID (e.g. name@gmail.com)';
  }
  const domain = clean.split('@')[1] || '';
  if (EMAIL_TYPO_SUGGESTIONS[domain]) {
    return `Invalid domain "@${domain}". Did you mean @${EMAIL_TYPO_SUGGESTIONS[domain]}?`;
  }
  if (!TRUSTED_EMAIL_DOMAINS.has(domain)) {
    return 'Please enter a valid email address (like @gmail.com, @yahoo.com, or @outlook.com).';
  }
  return '';
}

export interface PasswordRuleCheck {
  lengthOk: boolean;
  hasLetter: boolean;
  hasDigit: boolean;
  hasAt: boolean;
  noSpaces: boolean;
  isValid: boolean;
}

export function evaluatePasswordRules(password: string): PasswordRuleCheck {
  const val = String(password || '');
  const lengthOk = val.length >= 6 && val.length <= 10;
  const hasLetter = /[a-zA-Z]/.test(val);
  const hasDigit = /[0-9]/.test(val);
  const hasAt = /@/.test(val);
  const noSpaces = !/\s/.test(val);
  return {
    lengthOk,
    hasLetter,
    hasDigit,
    hasAt,
    noSpaces,
    isValid: lengthOk && hasLetter && hasDigit && hasAt && noSpaces
  };
}

export function getPasswordError(password: string): string {
  const val = String(password || '');
  if (!val) return 'Password is required';
  const rules = evaluatePasswordRules(val);
  if (!rules.noSpaces) return 'Password cannot contain spaces';
  if (!rules.lengthOk) return 'Password must be 6 to 10 characters';
  if (!rules.hasLetter) return 'Password must include at least one letter';
  if (!rules.hasDigit) return 'Password must include at least one number';
  if (!rules.hasAt) return 'Password must include @';
  return '';
}

export function sanitizeDigits(value: string, maxLen: number): string {
  return String(value || '').replace(/\D/g, '').slice(0, maxLen);
}

export function isValidIndianMobile(phone: string): boolean {
  return INDIAN_MOBILE_REGEX.test(String(phone || '').trim());
}

export function getIndianMobileError(phone: string, required = true): string {
  const clean = String(phone || '').trim();
  if (!clean) return required ? '10-digit mobile number is required' : '';
  if (!INDIAN_MOBILE_REGEX.test(clean)) return 'Enter a valid 10-digit Indian mobile number';
  return '';
}

export function isValidIndianPincode(pincode: string): boolean {
  return INDIAN_PINCODE_REGEX.test(String(pincode || '').trim());
}

export function getIndianPincodeError(pincode: string, required = true): string {
  const clean = String(pincode || '').trim();
  if (!clean) return required ? '6-digit Indian pincode is required' : '';
  if (!INDIAN_PINCODE_REGEX.test(clean)) return 'Enter a valid 6-digit Indian pincode';
  return '';
}
