'use client';

export function ensureRazorpayScript(timeoutMs = 8000): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as any).Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="checkout.razorpay.com/v1/checkout.js"]'
    );
    const done = (ok: boolean) => {
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => done(Boolean((window as any).Razorpay)), timeoutMs);

    if (existing) {
      if ((window as any).Razorpay) {
        done(true);
        return;
      }
      existing.addEventListener('load', () => done(Boolean((window as any).Razorpay)), { once: true });
      existing.addEventListener('error', () => done(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => done(Boolean((window as any).Razorpay));
    script.onerror = () => done(false);
    document.body.appendChild(script);
  });
}
