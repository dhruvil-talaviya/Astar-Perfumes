import { NextResponse } from 'next/server';
import {
  INDIAN_CITIES_BY_STATE,
  fallbackLookupPincode,
  normalizeIndianStateName
} from '@/lib/indiaLocations';

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const pinCache = new Map<string, { state: string; city: string; expiresAt: number }>();

function matchCityInState(state: string, candidates: string[]): string {
  const list = INDIAN_CITIES_BY_STATE[state] || [];
  for (const raw of candidates) {
    const clean = String(raw || '').trim();
    if (!clean || /^na$/i.test(clean)) continue;
    const exact = list.find((c) => c.toLowerCase() === clean.toLowerCase());
    if (exact) return exact;
  }
  for (const raw of candidates) {
    const clean = String(raw || '').trim();
    if (clean && !/^na$/i.test(clean)) return clean;
  }
  return list[0] || '';
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ pin: string }> }
) {
  const { pin } = await context.params;
  const cleanPin = String(pin || '').replace(/\D/g, '').slice(0, 6);
  if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
    return NextResponse.json({ success: false, message: 'Invalid 6-digit Indian pincode' }, { status: 400 });
  }

  const cached = pinCache.get(cleanPin);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({
      success: true,
      data: { pincode: cleanPin, state: cached.state, city: cached.city, source: 'india-post' }
    });
  }

  try {
    const upstream = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
      signal: AbortSignal.timeout(4500),
      cache: 'no-store'
    });
    if (upstream.ok) {
      const json = await upstream.json();
      const first = Array.isArray(json) ? json[0] : null;
      const po = first?.Status === 'Success' && Array.isArray(first?.PostOffice) ? first.PostOffice[0] : null;
      if (po?.State) {
        const state = normalizeIndianStateName(po.State);
        const city = matchCityInState(state, [po.Block, po.District, po.Division, po.Region]);
        pinCache.set(cleanPin, { state, city, expiresAt: Date.now() + CACHE_TTL_MS });
        return NextResponse.json({
          success: true,
          data: { pincode: cleanPin, state, city, source: 'india-post' }
        });
      }
    }
  } catch {
    // fall through to built-in prefix fallback
  }

  const fb = fallbackLookupPincode(cleanPin);
  if (!fb) {
    return NextResponse.json({ success: false, message: 'Pincode details not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, data: fb });
}
