import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Counters {
  coingecko: number;
  etherscan: number;
  alchemy: number;
  rpc: number;
}

function jsonResp(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeMockFetch(counters: Counters, opts?: { latencyMs?: number; alchemy429?: () => boolean }) {
  const latencyMs = opts?.latencyMs ?? 5;
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (latencyMs > 0) await sleep(latencyMs);

    if (url.includes('api.coingecko.com')) {
      counters.coingecko++;
      const ids = (new URL(url).searchParams.get('ids') || '').split(',').filter(Boolean);
      const out: Record<string, { usd: number; usd_24h_change: number }> = {};
      for (const id of ids) out[id] = { usd: 1559.5, usd_24h_change: 1.2 };
      return jsonResp(out);
    }

    if (url.includes('api.etherscan.io') || url.includes('ftmscan.com')) {
      counters.etherscan++;
      return jsonResp({ status: '1', result: [{ hash: '0x1', from: '0x0000000000000000000000000000000000000001', to: '0x0000000000000000000000000000000000000002', value: '1', timeStamp: '1700000000', blockNumber: '1' }] });
    }

    if (url.includes('g.alchemy.com')) {
      counters.alchemy++;
      if (opts?.alchemy429?.()) return jsonResp({ error: 'rate limited' }, 429);
      if (url.includes('/nft/v3/')) return jsonResp({ ownedNfts: [] });
      const parsed = init?.body ? JSON.parse(String(init.body)) : {};
      if (Array.isArray(parsed)) {
        return jsonResp(parsed.map((c: { id: number }) => ({ jsonrpc: '2.0', id: c.id, result: '0x1' })));
      }
      if (parsed.method === 'eth_feeHistory') {
        return jsonResp({ jsonrpc: '2.0', id: 1, result: { baseFeePerGas: ['0x3b9aca00'] } });
      }
      return jsonResp({ jsonrpc: '2.0', id: 1, result: '0x3b9aca00' });
    }

    if (init?.method === 'POST') {
      counters.rpc++;
      const parsed = init?.body ? JSON.parse(String(init.body)) : {};
      if (parsed.method === 'eth_feeHistory') {
        return jsonResp({ jsonrpc: '2.0', id: 1, result: { baseFeePerGas: ['0x3b9aca00'] } });
      }
      return jsonResp({ jsonrpc: '2.0', id: 1, result: '0x3b9aca00' });
    }

    return jsonResp({ ok: true });
  };
}

describe('Security & 1,000-User Load Hardening Regression Tests', () => {
  const origFetch = global.fetch;
  const origAlchemy = process.env.ALCHEMY_API_KEY;
  const origEtherscan = process.env.ETHERSCAN_API_KEY;

  beforeEach(() => {
    vi.resetModules();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.ALCHEMY_API_KEY = 'test-alchemy-key';
    process.env.ETHERSCAN_API_KEY = 'test-etherscan-key';
  });

  afterEach(() => {
    global.fetch = origFetch;
    vi.restoreAllMocks();
    if (origAlchemy === undefined) Reflect.deleteProperty(process.env, 'ALCHEMY_API_KEY');
    else process.env.ALCHEMY_API_KEY = origAlchemy;
    if (origEtherscan === undefined) Reflect.deleteProperty(process.env, 'ETHERSCAN_API_KEY');
    else process.env.ETHERSCAN_API_KEY = origEtherscan;
  });

  it('blocks SSRF targets on /api/proxy and /api/scan with zero upstream fetches', async () => {
    const c: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(c, { latencyMs: 1 })) as typeof fetch;
    const { POST: proxyPost } = await import('../src/app/api/proxy/route');
    const { GET: scanGet } = await import('../src/app/api/scan/route');

    const pRes = await proxyPost(
      new Request('http://localhost/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.1' },
        body: JSON.stringify({ url: 'https://169.254.169.254/latest/meta-data/', method: 'GET' }),
      })
    );
    expect(pRes.status).toBe(403);

    const sRes = await scanGet(
      new Request('http://localhost/api/scan?action=dapp&url=http%3A%2F%2F169.254.169.254%2F', {
        headers: { 'cf-connecting-ip': '198.51.100.2' },
      })
    );
    expect(sRes.status).toBe(403);
    expect(c.coingecko + c.etherscan + c.alchemy + c.rpc).toBe(0);
  });

  it('/api/proxy enforces batch cap (10), payload size cap, and RPC method allowlist', async () => {
    const c: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(c, { latencyMs: 1 })) as typeof fetch;
    const { POST: proxyPost } = await import('../src/app/api/proxy/route');

    const batch500 = Buffer.from(
      JSON.stringify({ chainId: 8453, method: Array.from({ length: 500 }, () => ({ method: 'eth_blockNumber', params: [] })) })
    ).toString('base64');
    const res500 = await proxyPost(
      new Request('http://localhost/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.11' },
        body: JSON.stringify({ logType: 'system_event', data: batch500 }),
      })
    );
    expect(res500.status).toBe(400);

    const oversized = await proxyPost(
      new Request('http://localhost/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.12' },
        body: JSON.stringify({ logType: 'system_event', data: 'A'.repeat(33_000) }),
      })
    );
    expect(oversized.status).toBe(413);

    const disallowed = Buffer.from(
      JSON.stringify({ chainId: 8453, method: 'debug_traceTransaction', params: ['0x0'] })
    ).toString('base64');
    const resDisallowed = await proxyPost(
      new Request('http://localhost/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.13' },
        body: JSON.stringify({ logType: 'system_event', data: disallowed }),
      })
    );
    expect(resDisallowed.status).toBe(403);
    expect(c.alchemy + c.rpc).toBe(0);

    const okBatch = Buffer.from(
      JSON.stringify({ chainId: 8453, method: [{ method: 'eth_blockNumber', params: [] }] })
    ).toString('base64');
    const resOk = await proxyPost(
      new Request('http://localhost/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.14' },
        body: JSON.stringify({ logType: 'system_event', data: okBatch }),
      })
    );
    expect(resOk.status).toBe(200);
  });

  it('/api/tokens rejects >25 tokens and /api/nfts blocks query-param injection', async () => {
    const c: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(c, { latencyMs: 1 })) as typeof fetch;
    const { POST: tokensPost } = await import('../src/app/api/tokens/route');
    const { POST: nftsPost } = await import('../src/app/api/nfts/route');

    const tokens = Array.from({ length: 50 }, (_, i) => ({
      address: '0x' + (i + 1).toString(16).padStart(40, '0'),
    }));
    const tRes = await tokensPost(
      new Request('http://localhost/api/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.21' },
        body: JSON.stringify({ address: '0x0000000000000000000000000000000000000001', chainId: 8453, tokens }),
      })
    );
    expect(tRes.status).toBe(400);

    const nRes = await nftsPost(
      new Request('http://localhost/api/nfts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.22' },
        body: JSON.stringify({ address: '0x0000000000000000000000000000000000000001&pageSize=100', chainId: 8453 }),
      })
    );
    expect(nRes.status).toBe(400);
    expect(c.alchemy + c.rpc).toBe(0);
  });

  it('/api/prices rejects >40 IDs and sets edge cache headers', async () => {
    const c: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(c, { latencyMs: 1 })) as typeof fetch;
    const { GET: pricesGet } = await import('../src/app/api/prices/route');

    const tooMany = Array.from({ length: 200 }, (_, i) => `fake-coin-${i}`).join(',');
    const badRes = await pricesGet(new Request(`http://localhost/api/prices?ids=${tooMany}`));
    expect(badRes.status).toBe(400);
    expect(c.coingecko).toBe(0);

    const okRes = await pricesGet(new Request('http://localhost/api/prices?ids=ethereum'));
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Cache-Control')).toContain('s-maxage=30');
  });

  it('rpc-registry recovers Alchemy automatically after 30s cooldown TTL', async () => {
    const nowSpy = vi.spyOn(Date, 'now');
    let t = 1_700_000_000_000;
    nowSpy.mockImplementation(() => t);
    let failAlchemy = true;
    const c: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(c, { latencyMs: 1, alchemy429: () => failAlchemy })) as typeof fetch;

    const { resolveRpcUrl } = await import('../lib/rpc-registry');
    const first = await resolveRpcUrl(8453);
    expect(first).toBe('https://mainnet.base.org');
    expect(c.alchemy).toBe(1);

    failAlchemy = false;
    t += 31_000;
    const recovered = await resolveRpcUrl(8453);
    expect(recovered).toContain('base-mainnet.g.alchemy.com');
    expect(c.alchemy).toBe(2);
  });

  it('coalesces 1,000 concurrent users on /api/prices, /api/gas, and /api/txhistory', async () => {
    // 1. Cold /api/prices -> 1 CoinGecko call
    const cp: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(cp, { latencyMs: 10 })) as typeof fetch;
    const { GET: pricesGet } = await import('../src/app/api/prices/route');
    const pRes = await Promise.all(
      Array.from({ length: 1000 }, (_, i) =>
        pricesGet(
          new Request('http://localhost/api/prices?ids=ethereum,usd-coin,tether', {
            headers: { 'cf-connecting-ip': `100.64.${Math.floor(i / 250)}.${(i % 250) + 1}` },
          })
        )
      )
    );
    expect(pRes.every((r) => r.status === 200)).toBe(true);
    expect(cp.coingecko).toBe(1);

    // 2. /api/gas -> <= 3 RPC calls (1 health probe + 1 eth_gasPrice + 1 eth_feeHistory)
    vi.resetModules();
    const cg: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(cg, { latencyMs: 10 })) as typeof fetch;
    const { GET: gasGet } = await import('../src/app/api/gas/route');
    const gRes = await Promise.all(
      Array.from({ length: 1000 }, (_, i) =>
        gasGet(
          new Request('http://localhost/api/gas?chainId=8453', {
            headers: { 'cf-connecting-ip': `100.65.${Math.floor(i / 250)}.${(i % 250) + 1}` },
          })
        )
      )
    );
    expect(gRes.every((r) => r.status === 200)).toBe(true);
    expect(gRes[0].headers.get('Cache-Control')).toContain('s-maxage=12');
    expect(cg.alchemy + cg.rpc).toBeLessThanOrEqual(3);

    // 3. /api/txhistory (same address, 1,000 overlapping requests) -> 1 Etherscan call
    vi.resetModules();
    const ct: Counters = { coingecko: 0, etherscan: 0, alchemy: 0, rpc: 0 };
    global.fetch = vi.fn(makeMockFetch(ct, { latencyMs: 10 })) as typeof fetch;
    const { POST: txPost } = await import('../src/app/api/txhistory/route');
    const tRes = await Promise.all(
      Array.from({ length: 1000 }, (_, i) =>
        txPost(
          new Request('http://localhost/api/txhistory', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'cf-connecting-ip': `100.66.${Math.floor(i / 250)}.${(i % 250) + 1}`,
            },
            body: JSON.stringify({
              address: '0x000000000000000000000000000000000000dead',
              chainId: 8453,
            }),
          })
        )
      )
    );
    expect(tRes.every((r) => r.status === 200)).toBe(true);
    expect(ct.etherscan).toBe(1);

    console.log(
      'HARDENING_METRICS_JSON=' +
        JSON.stringify({
          prices_1000_upstream_calls: cp.coingecko,
          gas_1000_upstream_calls: cg.alchemy + cg.rpc,
          txhistory_1000_same_addr_upstream_calls: ct.etherscan,
        })
    );
  }, 60_000);
});
