import { NextResponse } from 'next/server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const GOPLUS_BASE = 'https://api.gopluslabs.io/api/v1';
const HONEYPOT_BASE = 'https://api.honeypot.is/v2/IsHoneypot';
const SCAN_CACHE_TTL_MS = 5 * 60_000;
const SCAN_CACHE_MAX = 400;

interface CacheEntry {
  ts: number;
  data: Record<string, unknown>;
}

const scanCache = new Map<string, CacheEntry>();

function getCachedScan(key: string): Record<string, unknown> | null {
  const hit = scanCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > SCAN_CACHE_TTL_MS) {
    scanCache.delete(key);
    return null;
  }
  return hit.data;
}

function setCachedScan(key: string, data: Record<string, unknown>): void {
  if (scanCache.size >= SCAN_CACHE_MAX) {
    const oldestKey = scanCache.keys().next().value;
    if (oldestKey) scanCache.delete(oldestKey);
  }
  scanCache.set(key, { ts: Date.now(), data });
}

function isGoPlusRateLimited(payload: Record<string, unknown> | null): boolean {
  return Boolean(payload && (payload.code === 4029 || payload.code === 429));
}

async function fetchHoneypotFallback(chainId: string, address: string): Promise<Record<string, unknown> | null> {
  try {
    const url = `${HONEYPOT_BASE}?address=${encodeURIComponent(address)}&chainID=${encodeURIComponent(chainId)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'ABDWallet/1.0 (+https://www.abdwallet.com)' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const h = await res.json();
    const key = address.toLowerCase();
    const buyTaxPct = Number(h?.simulationResult?.buyTax ?? 0);
    const sellTaxPct = Number(h?.simulationResult?.sellTax ?? 0);
    return {
      code: 1,
      source: 'honeypot.is',
      result: {
        [key]: {
          token_name: h?.token?.name ?? '',
          token_symbol: h?.token?.symbol ?? '',
          is_honeypot: h?.honeypotResult?.isHoneypot ? '1' : '0',
          is_open_source: h?.contractCode?.openSource ? '1' : '0',
          is_proxy: h?.contractCode?.isProxy ? '1' : '0',
          external_call: h?.contractCode?.hasProxyCalls ? '1' : '0',
          buy_tax: String(Number.isFinite(buyTaxPct) ? buyTaxPct / 100 : 0),
          sell_tax: String(Number.isFinite(sellTaxPct) ? sellTaxPct / 100 : 0),
        },
      },
    };
  } catch {
    return null;
  }
}

async function fetchGoPlus(url: string): Promise<{ ok: boolean; rateLimited: boolean; data: Record<string, unknown> | null }> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'ABDWallet/1.0 (+https://www.abdwallet.com)' },
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  });
  if (res.status === 429) return { ok: false, rateLimited: true, data: null };
  if (!res.ok) return { ok: false, rateLimited: false, data: null };
  const data = (await res.json()) as Record<string, unknown>;
  if (isGoPlusRateLimited(data)) return { ok: false, rateLimited: true, data };
  return { ok: true, rateLimited: false, data };
}

/**
 * Security scanner proxy — GoPlus primary + Honeypot.is fallback on token scans.
 */
export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, 60, 60_000);
  if (!limit.allowed) return limit.response!;

  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');

  try {
    if (action === 'token') {
      const chainId = searchParams.get('chainId') || '1';
      const address = searchParams.get('address');
      if (!address) {
        return NextResponse.json({ error: 'Address required' }, { status: 400 });
      }
      const cacheKey = `token:${chainId}:${address.toLowerCase()}`;
      const cached = getCachedScan(cacheKey);
      if (cached) return NextResponse.json(cached);

      const url = `${GOPLUS_BASE}/token_security/${encodeURIComponent(chainId)}?contract_addresses=${encodeURIComponent(address.toLowerCase())}`;
      const gp = await fetchGoPlus(url);
      if (gp.ok && gp.data && gp.data.result) {
        const resObj = gp.data.result as Record<string, unknown>;
        if (Object.keys(resObj).length > 0) {
          setCachedScan(cacheKey, gp.data);
          return NextResponse.json(gp.data);
        }
      }

      const fallback = await fetchHoneypotFallback(chainId, address);
      if (fallback) {
        setCachedScan(cacheKey, fallback);
        return NextResponse.json(fallback);
      }

      return NextResponse.json({ result: {}, rateLimited: gp.rateLimited });
    }

    if (action === 'address') {
      const address = searchParams.get('address');
      if (!address) {
        return NextResponse.json({ error: 'Address required' }, { status: 400 });
      }
      const cacheKey = `address:${address.toLowerCase()}`;
      const cached = getCachedScan(cacheKey);
      if (cached) return NextResponse.json(cached);

      const url = `${GOPLUS_BASE}/address_security/${encodeURIComponent(address.toLowerCase())}`;
      const gp = await fetchGoPlus(url);
      if (gp.ok && gp.data && gp.data.result && Object.keys(gp.data.result as Record<string, unknown>).length > 0) {
        setCachedScan(cacheKey, gp.data);
        return NextResponse.json(gp.data);
      }
      return NextResponse.json({ result: {}, rateLimited: gp.rateLimited });
    }

    if (action === 'dapp') {
      const targetUrl = searchParams.get('url');
      if (!targetUrl) {
        return NextResponse.json({ error: 'URL required' }, { status: 400 });
      }

      let parsed: URL;
      try {
        parsed = new URL(targetUrl);
      } catch {
        return NextResponse.json({ error: 'Invalid target URL' }, { status: 400 });
      }

      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return NextResponse.json({ error: 'Invalid URL protocol' }, { status: 400 });
      }

      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '::1' ||
        host === '0.0.0.0' ||
        host.startsWith('192.168.') ||
        host.startsWith('10.') ||
        host.startsWith('172.') ||
        host.startsWith('169.254.')
      ) {
        return NextResponse.json({ error: 'Scanning private or internal targets is not permitted' }, { status: 403 });
      }

      const cacheKey = `dapp:${parsed.href}`;
      const cached = getCachedScan(cacheKey);
      if (cached) return NextResponse.json(cached);

      const url = `${GOPLUS_BASE}/dapp_security?url=${encodeURIComponent(targetUrl)}`;
      const gp = await fetchGoPlus(url);
      if (gp.ok && gp.data && gp.data.result && Object.keys(gp.data.result as Record<string, unknown>).length > 0) {
        setCachedScan(cacheKey, gp.data);
        return NextResponse.json(gp.data);
      }
      return NextResponse.json({ result: {}, rateLimited: gp.rateLimited });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    console.error('Scan API error:', err);
    return NextResponse.json({ result: {}, error: 'Scan request failed' }, { status: 200 });
  }
}
