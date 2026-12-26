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

/**
 * Fetches transaction history from Etherscan V2 or fallback explorer APIs.
 * Accepts { address, chainId } only — explorer resolved server-side (SSRF-safe).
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

    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) });
    if (!res.ok) {
      return NextResponse.json([]);
    }
    const data = await res.json().catch(() => null);

    if (!data || data.status !== '1' || !Array.isArray(data.result)) {
      return NextResponse.json([]);
    }

    const lowerAddr = address.toLowerCase();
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

    return NextResponse.json(transactions);
  } catch (err) {
    console.error('Tx history fetch error:', err);
    return NextResponse.json({ error: 'Failed to fetch tx history' }, { status: 500 });
  }
}
