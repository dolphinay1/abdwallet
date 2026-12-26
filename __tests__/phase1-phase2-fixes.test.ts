import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { ethers } from 'ethers';
import { saveCustomToken } from '../lib/custom-tokens';
import { fetchTokenBalances } from '../lib/tokens';
import { queryBalance } from '../lib/custom-apis';
import { scatterStore } from '../lib/memory-vault';
import { ephemeralSign } from '../lib/signer';
import { LightningTab } from '../components/dashboard/tabs/LightningTab';

describe('Phase 1 & Phase 2 End-to-End Fixes', () => {
  const origFetch = global.fetch;

  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  afterEach(() => {
    global.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it('/api/custom-call blocks SSRF, HTTP, non-443 ports, disallowed RPC methods, and privateKey leaks', async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x2105' }), { status: 200 }));
    global.fetch = fetchSpy as typeof fetch;

    const { POST } = await import('../src/app/api/custom-call/route');

    const badCases = [
      { body: { mode: 'rpc', rpcUrl: 'https://169.254.169.254/latest/meta-data/', method: 'eth_chainId' }, expectStatus: 403 },
      { body: { mode: 'rpc', rpcUrl: 'https://127.0.0.1/', method: 'eth_chainId' }, expectStatus: 403 },
      { body: { mode: 'rpc', rpcUrl: 'http://mainnet.base.org/', method: 'eth_chainId' }, expectStatus: 400 },
      { body: { mode: 'rpc', rpcUrl: 'https://mainnet.base.org:8545/', method: 'eth_chainId' }, expectStatus: 400 },
      { body: { mode: 'rpc', rpcUrl: 'https://mainnet.base.org/', method: 'debug_traceTransaction' }, expectStatus: 403 },
      { body: { mode: 'json_post', url: 'https://api.example.com/send', body: '{"privateKey":"0xabc"}' }, expectStatus: 400 },
    ];

    for (const c of badCases) {
      const res = await POST(
        new Request('http://localhost/api/custom-call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.77' },
          body: JSON.stringify(c.body),
        })
      );
      expect(res.status).toBe(c.expectStatus);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(0);

    // Direct public IPv4 literal avoids flaky local DNS in unit test
    const okRes = await POST(
      new Request('http://localhost/api/custom-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.78' },
        body: JSON.stringify({ mode: 'rpc', rpcUrl: 'https://1.1.1.1/', method: 'eth_chainId', params: [] }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ jsonrpc: '2.0', id: 1, result: '0x2105' });

    const okGet = await POST(
      new Request('http://localhost/api/custom-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.79' },
        body: JSON.stringify({ mode: 'json_get', url: 'https://1.1.1.1/bal' }),
      })
    );
    expect(okGet.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('lib/tokens.ts forwards saved customTokens for built-in chains and uses /api/custom-call for custom chains', async () => {
    saveCustomToken({
      chainId: 8453,
      contractAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      symbol: 'USDC',
      name: 'USD Coin',
      decimals: 6,
    });
    saveCustomToken({
      chainId: 99999,
      contractAddress: '0x00000000000000000000000000000000000000aa',
      symbol: 'CTK',
      name: 'Custom Token',
      decimals: 18,
    });

    const captured: Array<{ url: string; body: Record<string, unknown> }> = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      captured.push({ url, body });
      if (url === '/api/tokens') return new Response(JSON.stringify([]), { status: 200 });
      if (body.method === 'eth_getBalance') {
        return new Response(JSON.stringify({ result: '0xde0b6b3a7640000' }), { status: 200 });
      }
      return new Response(JSON.stringify({ result: '0x0000000000000000000000000000000000000000000000001bc16d674ec80000' }), { status: 200 });
    }) as typeof fetch;

    await fetchTokenBalances('0x0000000000000000000000000000000000000001', 8453);
    expect(captured[0].url).toBe('/api/tokens');
    expect((captured[0].body.tokens as Array<{ symbol: string }>).map((t) => t.symbol)).toEqual(['USDC']);

    const customBals = await fetchTokenBalances(
      '0x0000000000000000000000000000000000000001',
      99999,
      'https://rpc.example.com'
    );
    expect(customBals.length).toBe(2);
    expect(customBals[0].balance).toBe('1.0');
    expect(customBals[1].symbol).toBe('CTK');
    expect(customBals[1].balance).toBe('2.0');
  });

  it('lib/custom-apis.ts routes queryBalance through /api/custom-call and extracts nested JSON path', async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('/api/custom-call');
      const body = JSON.parse(String(init?.body));
      expect(body.mode).toBe('json_get');
      expect(body.url).toContain('0x0000000000000000000000000000000000000001');
      return new Response(JSON.stringify({ data: { wallet: { balance: '2500000' } } }), { status: 200 });
    }) as typeof fetch;

    const val = await queryBalance(
      {
        id: '1',
        name: 'Test API',
        symbol: 'TST',
        decimals: 6,
        balanceEndpoint: 'https://api.example.com/u/{address}',
        balanceJsonPath: 'wallet.balance',
      },
      '0x0000000000000000000000000000000000000001'
    );
    expect(val).toBe(2.5);
  });

  it('ephemeralSign signs a valid EIP-1559 type-2 swap transaction with nonce & maxFeePerGas (no gasPrice)', async () => {
    const testWallet = new ethers.Wallet('0x' + '11'.repeat(32));
    const store = scatterStore(testWallet.privateKey);
    const signed = await ephemeralSign(store, {
      to: '0x000000000000000000000000000000000000dead',
      value: 1_000_000_000_000_000n,
      data: '0x1234',
      chainId: 8453,
      nonce: 7,
      gasLimit: 250_000n,
      maxFeePerGas: 2_000_000_000n,
      maxPriorityFeePerGas: 100_000_000n,
    });
    const parsed = ethers.Transaction.from(signed);
    expect(parsed.type).toBe(2);
    expect(parsed.nonce).toBe(7);
    expect(parsed.from?.toLowerCase()).toBe(testWallet.address.toLowerCase());
  });

  it('ABDProvider routes ethers v6 Contract read calls (_send) through /api/proxy system_event', async () => {
    const { getProvider } = await import('../lib/provider');
    const encodedUsdc = new ethers.AbiCoder().encode(['string'], ['USDC']);
    let sawSystemEvent = false;
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toContain('/api/proxy');
      const body = JSON.parse(String(init?.body));
      expect(body.logType).toBe('system_event');
      const decoded = JSON.parse(Buffer.from(body.data, 'base64').toString('utf8'));
      expect(decoded.chainId).toBe(8453);
      expect(decoded.method).toBe('eth_call');
      sawSystemEvent = true;
      return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: encodedUsdc }), { status: 200 });
    }) as typeof fetch;

    const contract = new ethers.Contract(
      '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      ['function symbol() view returns (string)'],
      getProvider(8453)
    );
    const sym = await contract.symbol();
    expect(sawSystemEvent).toBe(true);
    expect(sym).toBe('USDC');
  });

  it('LightningTab renders clickable WebLN links and replaces discontinued Mutiny with Alby Hub', () => {
    render(React.createElement(LightningTab));
    const links = screen.getAllByRole('link');
    const hrefs = links.map((l) => l.getAttribute('href'));
    expect(hrefs).toContain('https://getalby.com');
    expect(hrefs).toContain('https://zeusln.com');
    expect(hrefs).toContain('https://albyhub.com');
    expect(screen.queryByText(/Mutiny/i)).toBeNull();
  });
});
