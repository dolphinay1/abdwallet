import { NextResponse } from 'next/server';
import { checkRateLimitAsync } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

interface NFTItem {
  tokenId: string;
  contractAddress: string;
  name: string;
  imageUrl: string;
  collectionName: string;
}

/**
 * Fetches NFT holdings for an EVM address via Alchemy NFT API.
 * API key resolution: request body first, then ALCHEMY_API_KEY env fallback.
 * Returns a plain NFTItem[] so the client can consume it directly.
 */
const ALCHEMY_NETWORK: Record<number, string> = {
  1: 'eth-mainnet',
  11155111: 'eth-sepolia',
  8453: 'base-mainnet',
  84532: 'base-sepolia',
  42161: 'arb-mainnet',
  421614: 'arb-sepolia',
  10: 'opt-mainnet',
  137: 'polygon-mainnet',
};

const NFT_CACHE_TTL_MS = 60_000;
const NFT_CACHE_MAX = 500;
const NFT_CACHE = new Map<string, { items: NFTItem[]; ts: number }>();
const inflightNfts = new Map<string, Promise<NFTItem[]>>();

function setNftCache(key: string, items: NFTItem[]): void {
  if (NFT_CACHE.size >= NFT_CACHE_MAX) {
    const oldest = NFT_CACHE.keys().next().value;
    if (oldest) NFT_CACHE.delete(oldest);
  }
  NFT_CACHE.set(key, { items, ts: Date.now() });
}

export async function POST(req: Request) {
  const limit = await checkRateLimitAsync(req, 60, 60_000);
  if (!limit.allowed) return limit.response!;

  try {
    const body = await req.json();
    const { address, chainId } = body;

    if (typeof address !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
      return NextResponse.json({ error: 'Valid EVM address is required' }, { status: 400 });
    }

    const numericChainId = Number(chainId);
    const key = process.env.ALCHEMY_API_KEY;
    const network = ALCHEMY_NETWORK[numericChainId];
    // No key or chain not supported by Alchemy NFT API — empty list, not an error
    if (!key || !network) {
      return NextResponse.json([]);
    }

    const cacheKey = `${numericChainId}:${address.toLowerCase()}`;
    const cached = NFT_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.ts < NFT_CACHE_TTL_MS) {
      return NextResponse.json(cached.items);
    }

    let pending = inflightNfts.get(cacheKey);
    if (!pending) {
      const url = `https://${network}.g.alchemy.com/nft/v3/${key}/getNFTsForOwner?owner=${encodeURIComponent(address)}&withMetadata=true&pageSize=20`;
      pending = (async (): Promise<NFTItem[]> => {
        const res = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
        if (!res.ok) return [];
        const data = await res.json().catch(() => null);
        if (!data || !Array.isArray(data.ownedNfts)) return [];
        const nfts: NFTItem[] = data.ownedNfts.map((nft: Record<string, unknown>) => {
          const meta = (nft.image || {}) as Record<string, string>;
          const contract = (nft.contract || {}) as Record<string, string>;
          return {
            tokenId: String(nft.tokenId || ''),
            contractAddress: contract.address || '',
            name: String(nft.name || `#${nft.tokenId}`),
            imageUrl: meta.cachedUrl || meta.originalUrl || '',
            collectionName: contract.name || 'Unknown Collection',
          };
        });
        setNftCache(cacheKey, nfts);
        return nfts;
      })().finally(() => {
        inflightNfts.delete(cacheKey);
      });
      inflightNfts.set(cacheKey, pending);
    }

    const items = await pending;
    return NextResponse.json(items);
  } catch {
    return NextResponse.json([]);
  }
}
