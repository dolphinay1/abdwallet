// Server-side RPC registry — resolves chainId to a JSON-RPC endpoint.
// Prefers private RPCs from env; falls back to public endpoints.
// Used only by API routes (never shipped to the browser).

import { getChainById } from '@/lib/chains';

const ENV_RPC: Record<number, string | undefined> = {
  1: process.env.RPC_ETHEREUM,
  56: process.env.RPC_BNB,
  137: process.env.RPC_POLYGON,
  42161: process.env.RPC_ARBITRUM,
  10: process.env.RPC_OPTIMISM,
  8453: process.env.RPC_BASE,
  43114: process.env.RPC_AVALANCHE,
  250: process.env.RPC_FANTOM,
};

const ALCHEMY_NETWORK: Record<number, string> = {
  1: 'eth-mainnet',
  8453: 'base-mainnet',
  42161: 'arb-mainnet',
  10: 'opt-mainnet',
  137: 'polygon-mainnet',
  11155111: 'eth-sepolia',
  84532: 'base-sepolia',
  421614: 'arb-sepolia',
};

// Ordered public fallbacks per chain — first healthy one wins (probed on demand).
const PUBLIC_RPC: Record<number, string[]> = {
  1: ['https://ethereum-rpc.publicnode.com', 'https://1rpc.io/eth', 'https://eth.drpc.org', 'https://cloudflare-eth.com'],
  56: ['https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed1.defibit.io', 'https://1rpc.io/bnb', 'https://binance.llamarpc.com'],
  137: ['https://polygon-bor-rpc.publicnode.com', 'https://1rpc.io/matic', 'https://polygon-rpc.com'],
  42161: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com', 'https://1rpc.io/arb'],
  10: ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com', 'https://1rpc.io/op'],
  8453: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com', 'https://1rpc.io/base'],
  43114: ['https://api.avax.network/ext/bc/C/rpc', 'https://avalanche.public-rpc.com'],
  250: ['https://rpc.ftm.tools', 'https://fantom-rpc.publicnode.com'],
  324: ['https://mainnet.era.zksync.io'],
  59144: ['https://rpc.linea.build'],
  534352: ['https://rpc.scroll.io'],
  81457: ['https://rpc.blast.io'],
  100: ['https://rpc.gnosischain.com'],
  42220: ['https://forno.celo.org'],
  25: ['https://evm.cronos.org'],
  1284: ['https://rpc.api.moonbeam.network'],
  5000: ['https://rpc.mantle.xyz'],
  1101: ['https://zkevm-rpc.com'],
  1313161554: ['https://mainnet.aurora.dev', 'https://aurora.drpc.org'],
  1088: ['https://andromeda.metis.io/?owner=1088', 'https://metis.drpc.org'],
  2222: ['https://evm.kava.io', 'https://kava.drpc.org'],
  8217: ['https://public-en.node.kaia.io', 'https://klaytn.drpc.org'],
  122: ['https://rpc.fuse.io', 'https://fuse.drpc.org'],
  11155111: ['https://ethereum-sepolia-rpc.publicnode.com'],
  84532: ['https://sepolia.base.org'],
  421614: ['https://sepolia-rollup.arbitrum.io/rpc'],
};

// Endpoints temporarily unhealthy at runtime — retried after cooldown TTL.
const unhealthyUntil = new Map<string, number>();
const UNHEALTHY_TTL = 30_000;
// Positive health cache — avoid re-probing healthy endpoints on every request.
const healthyUntil = new Map<string, number>();
const HEALTH_TTL = 5 * 60_000;
// In-flight health probe deduplication — prevents concurrent thundering herd.
const inflightHealth = new Map<string, Promise<boolean>>();

async function isHealthy(url: string): Promise<boolean> {
  const now = Date.now();
  const badUntil = unhealthyUntil.get(url);
  if (badUntil) {
    if (now < badUntil) return false;
    unhealthyUntil.delete(url);
  }
  const cached = healthyUntil.get(url);
  if (cached && now < cached) return true;

  const existing = inflightHealth.get(url);
  if (existing) return existing;

  const probe = (async (): Promise<boolean> => {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
        signal: AbortSignal.timeout(6_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (typeof data.result !== 'string') throw new Error('Bad RPC response');
      unhealthyUntil.delete(url);
      healthyUntil.set(url, Date.now() + HEALTH_TTL);
      return true;
    } catch {
      healthyUntil.delete(url);
      unhealthyUntil.set(url, Date.now() + UNHEALTHY_TTL);
      return false;
    }
  })().finally(() => {
    inflightHealth.delete(url);
  });

  inflightHealth.set(url, probe);
  return probe;
}

export function getCandidateRpcUrls(chainId: number): string[] {
  const candidates: string[] = [];
  const chain = getChainById(chainId);
  const chainEnv = chain?.rpcEnvKey ? process.env[chain.rpcEnvKey] : undefined;
  if (chainEnv) candidates.push(chainEnv);
  const env = ENV_RPC[chainId];
  if (env && !candidates.includes(env)) candidates.push(env);
  const alchemySlug = ALCHEMY_NETWORK[chainId];
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  if (alchemySlug && alchemyKey) {
    const alchemyUrl = `https://${alchemySlug}.g.alchemy.com/v2/${alchemyKey}`;
    if (!candidates.includes(alchemyUrl)) candidates.push(alchemyUrl);
  }
  for (const url of PUBLIC_RPC[chainId] ?? []) {
    if (!candidates.includes(url)) candidates.push(url);
  }
  return candidates;
}

export async function resolveRpcUrl(chainId: number): Promise<string | null> {
  for (const url of getCandidateRpcUrls(chainId)) {
    if (await isHealthy(url)) return url;
  }
  return null;
}

/** Performs a single JSON-RPC call against a resolved endpoint. */
export async function rpcRequest(rpcUrl: string, method: string, params: unknown[]): Promise<any> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'RPC error');
  return data.result;
}
