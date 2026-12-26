import { NextResponse } from 'next/server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

interface PriceEntry {
  price: number;
  change24h: number | null;
  timestamp: number;
}

const SERVER_PRICE_CACHE: Map<string, PriceEntry> = new Map();
const MAX_CACHE_ENTRIES = 500;
const MAX_IDS_PER_REQUEST = 40;
const VALID_ID_RE = /^[a-z0-9-]{1,64}$/i;
const CACHE_TTL_MS = 45_000; // 45 seconds fresh
const STALE_TTL_MS = 600_000; // 10 minutes stale tolerance
const PRICE_CACHE_HEADER = { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=300' };
const inflightPriceBatches = new Map<string, Promise<void>>();

function setPriceCache(id: string, entry: PriceEntry): void {
  if (!SERVER_PRICE_CACHE.has(id) && SERVER_PRICE_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldest = SERVER_PRICE_CACHE.keys().next().value;
    if (oldest) SERVER_PRICE_CACHE.delete(oldest);
  }
  SERVER_PRICE_CACHE.set(id, entry);
}

/**
 * Price oracle proxy — CoinGecko simple price with server-side stale-while-revalidate caching
 * and in-flight request coalescing. Returns { [id]: { price, change24h } }.
 */
export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, 120, 60_000);
  if (!limit.allowed) return limit.response!;

  const { searchParams } = new URL(req.url);
  const rawIds = (searchParams.get('ids') || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0 && VALID_ID_RE.test(s));
  const ids = Array.from(new Set(rawIds));

  if (ids.length === 0) {
    return NextResponse.json({ error: 'ids query param is required' }, { status: 400 });
  }
  if (ids.length > MAX_IDS_PER_REQUEST) {
    return NextResponse.json({ error: `Maximum ${MAX_IDS_PER_REQUEST} coin IDs per request` }, { status: 400 });
  }

  const now = Date.now();
  const needFetchIds: string[] = [];

  for (const id of ids) {
    const cached = SERVER_PRICE_CACHE.get(id);
    if (!cached || now - cached.timestamp > CACHE_TTL_MS) {
      needFetchIds.push(id);
    }
  }

  if (needFetchIds.length > 0) {
    const batchKey = [...needFetchIds].sort().join(',');
    let inflight = inflightPriceBatches.get(batchKey);
    if (!inflight) {
      inflight = (async () => {
        const fetchTs = Date.now();
        try {
          const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(batchKey)}&vs_currencies=usd&include_24hr_change=true`;
          const res = await fetch(url, {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'ABDWallet/1.0 (+https://www.abdwallet.com)',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(10_000),
          });
          if (res.ok) {
            const data = await res.json();
            for (const id of needFetchIds) {
              const entry = data[id];
              const prev = SERVER_PRICE_CACHE.get(id);
              const price = typeof entry?.usd === 'number' ? entry.usd : (prev?.price ?? 0);
              const change24h = typeof entry?.usd_24h_change === 'number' ? entry.usd_24h_change : (prev?.change24h ?? null);
              setPriceCache(id, { price, change24h, timestamp: fetchTs });
            }
          }
        } catch {
          // Keep stale cache entries intact on transient upstream failure
        }
      })().finally(() => {
        inflightPriceBatches.delete(batchKey);
      });
      inflightPriceBatches.set(batchKey, inflight);
    }
    await inflight;
  }

  const result: Record<string, { price: number; change24h: number | null }> = {};
  const afterNow = Date.now();
  for (const id of ids) {
    const cached = SERVER_PRICE_CACHE.get(id);
    if (cached && afterNow - cached.timestamp <= STALE_TTL_MS) {
      result[id] = { price: cached.price, change24h: cached.change24h };
    } else {
      result[id] = { price: 0, change24h: null };
    }
  }

  return NextResponse.json(result, { headers: PRICE_CACHE_HEADER });
}
