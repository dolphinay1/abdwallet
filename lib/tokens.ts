// Token balance fetching via server API (and SSRF-safe custom-call for custom chains)
import { ethers } from 'ethers';
import { loadCustomTokens } from './custom-tokens';
import { loadCustomChains } from './custom-chains';

export interface TokenBalance {
  symbol: string;
  name: string;
  decimals: number;
  balance: string;       // formatted
  balanceRaw: string;    // raw hex
  contractAddress: string | 'native';
  logo?: string;
  coingeckoId?: string;
}

const ERC20_BAL_IFACE = new ethers.Interface(['function balanceOf(address owner) view returns (uint256)']);

// Fetch native + ERC-20 token balances (including saved custom tokens)
export async function fetchTokenBalances(
  address: string,
  chainId: number,
  customRpcUrl?: string
): Promise<TokenBalance[]> {
  const customTokens = typeof window !== 'undefined' ? loadCustomTokens(chainId).slice(0, 25) : [];

  if (customRpcUrl) {
    const chainMeta = typeof window !== 'undefined' ? loadCustomChains().find((c) => c.id === chainId) : undefined;
    const result: TokenBalance[] = [];
    try {
      const balRes = await fetch('/api/custom-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'rpc', rpcUrl: customRpcUrl, method: 'eth_getBalance', params: [address, 'latest'] }),
      });
      const balJson = await balRes.json();
      const rawWei = typeof balJson?.result === 'string' ? BigInt(balJson.result) : 0n;
      result.push({
        symbol: chainMeta?.symbol ?? 'NATIVE',
        name: chainMeta?.name ?? 'Custom Network',
        decimals: chainMeta?.decimals ?? 18,
        balance: ethers.formatUnits(rawWei, chainMeta?.decimals ?? 18),
        balanceRaw: rawWei.toString(),
        contractAddress: 'native',
      });
    } catch {
      return [];
    }

    for (const ct of customTokens) {
      if (!ethers.isAddress(ct.contractAddress)) continue;
      try {
        const data = ERC20_BAL_IFACE.encodeFunctionData('balanceOf', [address]);
        const tRes = await fetch('/api/custom-call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'rpc',
            rpcUrl: customRpcUrl,
            method: 'eth_call',
            params: [{ to: ct.contractAddress, data }, 'latest'],
          }),
        });
        const tJson = await tRes.json();
        const raw = typeof tJson?.result === 'string' && tJson.result !== '0x' ? BigInt(tJson.result) : 0n;
        result.push({
          symbol: ct.symbol,
          name: ct.name,
          decimals: ct.decimals,
          balance: ethers.formatUnits(raw, ct.decimals),
          balanceRaw: raw.toString(),
          contractAddress: ct.contractAddress,
          logo: ct.logoUrl,
        });
      } catch {
        // Skip unreadable custom token
      }
    }
    return result;
  }

  try {
    const res = await fetch('/api/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address,
        chainId,
        tokens: customTokens.map((t) => ({ address: t.contractAddress, symbol: t.symbol })),
      }),
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

// Fetch transaction history via Alchemy
export interface TxRecord {
  hash: string;
  from: string;
  to: string;
  value: string;
  asset: string;
  direction: 'in' | 'out';
  timestamp: number;
  blockNum: string;
}

export async function fetchTxHistory(
  address: string,
  chainId: number
): Promise<TxRecord[]> {
  try {
    const res = await fetch('/api/txhistory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, chainId }),
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}
