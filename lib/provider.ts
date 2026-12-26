// RPC Proxy-Provider — Block 3
import { ethers } from 'ethers';
import { CHAINS } from './chains';
import { loadCustomChains } from './custom-chains';

// Custom provider pointing to our internal /api/proxy (or /api/custom-call for user custom chains)
export class ABDProvider extends ethers.JsonRpcProvider {
  private _chainId: number;
  private _customRpcUrl?: string;

  constructor(chainId = 1, customRpcUrl?: string) {
    const network = ethers.Network.from(chainId);
    super('/api/proxy', network, { staticNetwork: network, batchMaxCount: 1 });
    this._chainId = chainId;
    this._customRpcUrl = customRpcUrl;
  }

  async _detectNetwork(): Promise<ethers.Network> {
    return ethers.Network.from(this._chainId);
  }

  // Ethers v6 internally invokes _send() for call(), getBalance(), getFeeData(),
  // getTransactionCount(), estimateGas(), and Contract read calls.
  async _send(
    payload: ethers.JsonRpcPayload | Array<ethers.JsonRpcPayload>
  ): Promise<Array<ethers.JsonRpcResult>> {
    const items = Array.isArray(payload) ? payload : [payload];
    const results: Array<ethers.JsonRpcResult> = [];
    for (const item of items) {
      const raw = await this.send(
        item.method,
        Array.isArray(item.params) ? item.params : []
      );
      if (raw && typeof raw === 'object' && 'error' in (raw as Record<string, unknown>)) {
        const errObj = (raw as { error: { code?: number; message?: string } }).error;
        results.push({
          id: item.id,
          error: {
            code: typeof errObj?.code === 'number' ? errObj.code : -32603,
            message: errObj?.message || 'RPC error',
          },
        } as unknown as ethers.JsonRpcResult);
      } else {
        results.push({ id: item.id, result: raw });
      }
    }
    return results;
  }

  // Override send to route through /api/proxy (built-in) or /api/custom-call (custom chain)
  async send(method: string, params: Array<unknown>): Promise<unknown> {
    let customRpc = this._customRpcUrl;
    if (!customRpc && typeof window !== 'undefined' && !CHAINS.some((c) => c.id === this._chainId)) {
      customRpc = loadCustomChains().find((c) => c.id === this._chainId)?.rpcUrl;
    }

    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost:3000';

    const url = customRpc ? `${origin}/api/custom-call` : `${origin}/api/proxy`;
    const payload = customRpc
      ? { mode: 'rpc', rpcUrl: customRpc, method, params }
      : {
          logType: 'system_event',
          data: btoa(JSON.stringify({ method, params, chainId: this._chainId })),
        };

    const maxRetries = 2;
    let attempt = 0;

    while (attempt <= maxRetries) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (response.ok) {
          const json = await response.json();
          if (json && typeof json === 'object' && 'result' in json) return json.result;
          return json;
        }

        if (attempt === maxRetries) {
          throw new Error('Network Syncing...');
        }
      } catch (err) {
        if (attempt === maxRetries) {
          throw err instanceof Error ? err : new Error('Network Syncing...');
        }
      }

      attempt++;
      await new Promise((r) => setTimeout(r, attempt * 300));
    }

    throw new Error('Network Syncing...');
  }
}

const _providers = new Map<string, ABDProvider>();

export function getProvider(chainId = 1, customRpcUrl?: string): ABDProvider {
  const key = `${chainId}:${customRpcUrl ?? ''}`;
  if (!_providers.has(key)) {
    _providers.set(key, new ABDProvider(chainId, customRpcUrl));
  }
  return _providers.get(key)!;
}

export async function getStaticBalance(address: string, chainId = 1): Promise<string> {
  try {
    const provider = getProvider(chainId);
    const balance = await provider.getBalance(address);
    return ethers.formatEther(balance);
  } catch {
    return '0.0000';
  }
}
