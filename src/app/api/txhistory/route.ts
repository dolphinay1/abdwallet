import { NextResponse } from 'next/server';
import { getChainById } from '@/lib/chains';
import { checkRateLimitAsync } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

// Chains supported by Etherscan API V2 unified endpoint
const ETHERSCAN_V2_CHAINS = new Set<number>([
  1, 56, 137, 42161, 10, 8453, 43114, 59144, 534352, 81457,
  100, 42220, 25, 1284, 1101, 11155111, 84532, 421614,
]);

// Fallback explorer API endpoints for chains not on Etherscan V2
const FALLBACK_EXPLORER_API: Record<number, string> = {
  250: 'https://api.ftmscan.com/api',
  2222: 'https://api.kavascan.com/api',
  1313161554: 'https://api.aurorascan.dev/api',
};

const TX_CACHE_TTL_MS = 30_000;
const TX_STALE_TTL_MS = 5 * 60_000;
const TX_CACHE_MAX = 1_000;
const TX_CACHE = new Map<string, { data: unknown[]; ts: number }>();
const inflightTx = new Map<string, Promise<unknown[]>>();

function setTxCache(key: string, data: unknown[]): void {
  if (!TX_CACHE.has(key) && TX_CACHE.size >= TX_CACHE_MAX) {
    const oldest = TX_CACHE.keys().next().value;
    if (oldest) TX_CACHE.delete(oldest);
  }
  TX_CACHE.set(key, { data, ts: Date.now() });
}

/**
 * Fetches transaction history from Etherscan V2 or fallback explorer APIs.
 * Accepts { address, chainId } only — explorer resolved server-side (SSRF-safe),
 * with 30s bounded cache and in-flight request deduplication.
 * Returns TxRecord[] directly.
 */
export async function POST(req: Request) {
  const limit = await checkRateLimitAsync(req, 60, 60_000);
  if (!limit.allowed) return limit.response!;

  try {
    const body = await req.json();
    const { address, chainId } = body;

    if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
      return NextResponse.json({ error: 'address is required (0x + 40 hex chars)' }, { status: 400 });
    }

    const numericChainId = Number(chainId);
    const chain = chainId != null ? getChainById(numericChainId) : undefined;
    const key = process.env.ETHERSCAN_API_KEY || '';

    let url: string | null = null;
    if (ETHERSCAN_V2_CHAINS.has(numericChainId)) {
      url = `https://api.etherscan.io/v2/api?chainid=${numericChainId}&module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&page=1&offset=20&sort=desc&apikey=${key}`;
    } else if (FALLBACK_EXPLORER_API[numericChainId]) {
      url = `${FALLBACK_EXPLORER_API[numericChainId]}?module=account&action=txlist&address=${address}&startblock=0&endblock=99999999&page=1&offset=20&sort=desc&apikey=${key}`;
    }

    if (!url) {
      return NextResponse.json([]);
    }

    const lowerAddr = address.toLowerCase();
    const cacheKey = `${numericChainId}:${lowerAddr}`;
    const now = Date.now();
    const cached = TX_CACHE.get(cacheKey);
    if (cached && now - cached.ts < TX_CACHE_TTL_MS) {
      return NextResponse.json(cached.data);
    }

    let pending = inflightTx.get(cacheKey);
    if (!pending) {
      const fetchUrl = url;
      pending = (async (): Promise<unknown[]> => {
        const stale = TX_CACHE.get(cacheKey);
        const staleOk = stale && Date.now() - stale.ts <= TX_STALE_TTL_MS ? stale.data : [];
        const res = await fetch(fetchUrl, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
        if (!res.ok) return staleOk;
        const data = await res.json().catch(() => null);
        if (!data || data.status !== '1' || !Array.isArray(data.result)) {
          return staleOk;
        }
        const transactions = data.result.map((tx: Record<string, string>) => ({
          hash: tx.hash,
          from: tx.from,
          to: tx.to,
          value: tx.value,
          asset: chain?.symbol ?? 'ETH',
          direction: tx.from?.toLowerCase() === lowerAddr ? 'out' : 'in',
          timestamp: Number(tx.timeStamp) || 0,
          blockNum: tx.blockNumber,
        }));
        setTxCache(cacheKey, transactions);
        return transactions;
      })().catch(() => {
        const stale = TX_CACHE.get(cacheKey);
        return stale && Date.now() - stale.ts <= TX_STALE_TTL_MS ? stale.data : [];
      }).finally(() => {
        inflightTx.delete(cacheKey);
      });
      inflightTx.set(cacheKey, pending);
    }

    const transactions = await pending;
    return NextResponse.json(transactions);
  } catch (err) {
    console.error('Tx history fetch error:', err);
    return NextResponse.json({ error: 'Failed to fetch tx history' }, { status: 500 });
  }
}
