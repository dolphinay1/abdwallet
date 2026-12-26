import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ethers } from 'ethers';

const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const BASE_WETH = '0x4200000000000000000000000000000000000006';
const ARB_USDC = '0xaf88d065e77c8cC2239327C5EDb3A432268e5831';
const FROM_ADDR = '0x000000000000000000000000000000000000dEaD';
const TO_ADDR = '0xed7964BE2d4f4818Df90D6c7fCB3356fff54cb3d';

vi.mock('@/context/WalletContext', () => ({
  useWallet: () => ({
    activeAddress: FROM_ADDR,
    scatteredKeyStore: null,
  }),
}));

vi.mock('@/lib/tokens', () => ({
  fetchTokenBalances: vi.fn(async () => [
    {
      symbol: 'ETH',
      name: 'Ether',
      balance: '0.5',
      balanceRaw: '0x06f05b59d3b20000',
      decimals: 18,
      contractAddress: 'native',
      coingeckoId: 'ethereum',
    },
    {
      symbol: 'USDC',
      name: 'USD Coin',
      balance: '100',
      balanceRaw: '0x05f5e100',
      decimals: 6,
      contractAddress: BASE_USDC,
      coingeckoId: 'usd-coin',
    },
  ]),
}));

vi.mock('@/lib/prices', () => ({
  getPrices: vi.fn(async () => ({ ethereum: 3000 })),
  formatUSD: (n: number) => `$${n.toFixed(2)}`,
}));

vi.mock('@/lib/transaction', () => ({
  estimateFee: vi.fn(async () => ({ eth: '0.0001' })),
  buildMaskedTransaction: vi.fn(),
  stealthDelay: vi.fn(async () => {}),
  fireDummyEchoes: vi.fn(async () => {}),
}));

vi.mock('@/lib/security-scan', () => ({
  scanAddress: vi.fn(async () => ({ level: 'safe', flags: [] })),
  scanToken: vi.fn(async () => ({ level: 'safe', flags: [] })),
  riskColor: () => '#2b2d33',
  riskBg: () => 'rgba(43,45,51,0.08)',
}));

vi.mock('@/lib/address-book', () => ({
  loadContacts: vi.fn(() => [
    { id: 'c1', name: 'Main Vault', address: TO_ADDR, addedAt: 1 },
  ]),
}));

vi.mock('@/lib/provider', () => ({
  getProvider: () => ({
    getFeeData: async () => ({
      maxFeePerGas: ethers.parseUnits('1', 'gwei'),
      maxPriorityFeePerGas: ethers.parseUnits('0.1', 'gwei'),
      gasPrice: ethers.parseUnits('1', 'gwei'),
    }),
  }),
}));

describe('Sweep / Bridge (/api/swap + SwapModal + SendModal)', () => {
  const origFetch = global.fetch;
  const origIntegrator = process.env.LIFI_INTEGRATOR;
  const origFee = process.env.LIFI_FEE;

  beforeEach(() => {
    vi.resetModules();
    process.env.LIFI_INTEGRATOR = 'abdwallet';
    process.env.LIFI_FEE = '0.004';
  });

  afterEach(() => {
    global.fetch = origFetch;
    if (origIntegrator === undefined) Reflect.deleteProperty(process.env, 'LIFI_INTEGRATOR');
    else process.env.LIFI_INTEGRATOR = origIntegrator;
    if (origFee === undefined) Reflect.deleteProperty(process.env, 'LIFI_FEE');
    else process.env.LIFI_FEE = origFee;
    vi.restoreAllMocks();
  });

  it('forwards valid toAddress with integrator fee to LI.FI', async () => {
    let calledUrl = '';
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      calledUrl = String(input);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const { GET } = await import('../src/app/api/swap/route');
    const url =
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=42161` +
      `&fromToken=${ethers.ZeroAddress}&toToken=${ARB_USDC}` +
      `&fromAmount=100000000000000000&fromAddress=${FROM_ADDR}&toAddress=${TO_ADDR}`;

    const res = await GET(new Request(url, { headers: { 'cf-connecting-ip': '198.51.100.10' } }));
    expect(res.status).toBe(200);
    const parsed = new URL(calledUrl);
    expect(parsed.searchParams.get('toAddress')).toBe(TO_ADDR);
    expect(parsed.searchParams.get('integrator')).toBe('abdwallet');
    expect(parsed.searchParams.get('fee')).toBe('0.004');
  });

  it('rejects invalid toAddress with HTTP 400 without calling LI.FI', async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as typeof fetch;

    const { GET } = await import('../src/app/api/swap/route');
    const url =
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=42161` +
      `&fromToken=${ethers.ZeroAddress}&toToken=${ARB_USDC}` +
      `&fromAmount=100000000000000000&fromAddress=${FROM_ADDR}&toAddress=not-an-address`;

    const res = await GET(new Request(url, { headers: { 'cf-connecting-ip': '198.51.100.11' } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Invalid toAddress/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('blocks same-chain + same-token (case-insensitive) with HTTP 400 and 0% fee notice', async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as typeof fetch;

    const { GET } = await import('../src/app/api/swap/route');
    const upperHexToken = `0x${BASE_USDC.slice(2).toUpperCase()}`;
    const url =
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=8453` +
      `&fromToken=${BASE_USDC.toLowerCase()}&toToken=${upperHexToken}` +
      `&fromAmount=1000000&fromAddress=${FROM_ADDR}&toAddress=${TO_ADDR}`;

    const res = await GET(new Request(url, { headers: { 'cf-connecting-ip': '198.51.100.12' } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('0% fee');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('allows same-chain + different-token swap and cross-chain + same-symbol bridge', async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    global.fetch = fetchSpy as typeof fetch;

    const { GET } = await import('../src/app/api/swap/route');
    const swapUrl =
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=8453` +
      `&fromToken=${BASE_USDC}&toToken=${BASE_WETH}` +
      `&fromAmount=1000000&fromAddress=${FROM_ADDR}`;
    const bridgeUrl =
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=42161` +
      `&fromToken=${BASE_USDC}&toToken=${ARB_USDC}` +
      `&fromAmount=1000000&fromAddress=${FROM_ADDR}&toAddress=${TO_ADDR}`;

    const res1 = await GET(new Request(swapUrl, { headers: { 'cf-connecting-ip': '198.51.100.13' } }));
    const res2 = await GET(new Request(bridgeUrl, { headers: { 'cf-connecting-ip': '198.51.100.14' } }));
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('preserves zkSync Era (324) zero-fee guard even when toAddress is passed', async () => {
    let calledUrl = '';
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      calledUrl = String(input);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const { GET } = await import('../src/app/api/swap/route');
    const url =
      `http://localhost/api/swap?action=quote&fromChain=324&toChain=8453` +
      `&fromToken=${ethers.ZeroAddress}&toToken=${ethers.ZeroAddress}` +
      `&fromAmount=100000000000000000&fromAddress=${FROM_ADDR}&toAddress=${TO_ADDR}`;

    const res = await GET(new Request(url, { headers: { 'cf-connecting-ip': '198.51.100.15' } }));
    expect(res.status).toBe(200);
    const parsed = new URL(calledUrl);
    expect(parsed.searchParams.get('toAddress')).toBe(TO_ADDR);
    expect(parsed.searchParams.get('integrator')).toBeNull();
    expect(parsed.searchParams.get('fee')).toBeNull();
  });

  it('rejects malformed fromAmount and invalid token addresses with HTTP 400', async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as typeof fetch;

    const { GET } = await import('../src/app/api/swap/route');
    const badUrls = [
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=42161&fromToken=${ethers.ZeroAddress}&toToken=${ARB_USDC}&fromAmount=0&fromAddress=${FROM_ADDR}`,
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=42161&fromToken=${ethers.ZeroAddress}&toToken=${ARB_USDC}&fromAmount=1.5&fromAddress=${FROM_ADDR}`,
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=42161&fromToken=bad&toToken=${ARB_USDC}&fromAmount=1000&fromAddress=${FROM_ADDR}`,
      `http://localhost/api/swap?action=quote&fromChain=8453&toChain=42161&fromToken=${ethers.ZeroAddress}&toToken=bad&fromAmount=1000&fromAddress=${FROM_ADDR}`,
    ];

    for (let i = 0; i < badUrls.length; i++) {
      const res = await GET(new Request(badUrls[i], { headers: { 'cf-connecting-ip': `198.51.100.${20 + i}` } }));
      expect(res.status).toBe(400);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('renders SwapModal in Sweep / Bridge mode with destination input, fee disclosure, and same-chain guard', async () => {
    const baseEth = {
      address: ethers.ZeroAddress,
      symbol: 'ETH',
      name: 'Ether',
      decimals: 18,
      chainId: 8453,
    };
    const arbEth = {
      address: ethers.ZeroAddress,
      symbol: 'ETH',
      name: 'Ether',
      decimals: 18,
      chainId: 42161,
    };

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('action=tokens&chainId=8453')) {
        return new Response(JSON.stringify({ tokens: { 8453: [baseEth] } }), { status: 200 });
      }
      return new Response(JSON.stringify({ tokens: { 42161: [arbEth] } }), { status: 200 });
    }) as typeof fetch;

    const { SwapModal } = await import('../components/SwapModal');
    const onSwitchToSend = vi.fn();

    render(
      React.createElement(SwapModal, {
        onClose: vi.fn(),
        initialMode: 'bridge',
        initialFromChainId: 8453,
        initialToAddress: TO_ADDR,
        initialAmount: '0.1',
        onSwitchToSend,
      })
    );

    const destInput = await screen.findByPlaceholderText('0x... (leave blank for this wallet)');
    expect((destInput as HTMLInputElement).value).toBe(TO_ADDR);
    expect(screen.getByText(/0\.40% swap\/bridge routing fee/i)).toBeTruthy();
    expect(screen.getByText(/0% on standard sends/i)).toBeTruthy();

    // Wait for default Base ETH to load, then switch To chain to BASE to trigger Rule 3 guard
    await waitFor(() => {
      expect(screen.getAllByText('ETH').length).toBeGreaterThanOrEqual(2);
    });
    const baseButtons = screen.getAllByRole('button', { name: 'BASE' });
    fireEvent.click(baseButtons[1]);

    const switchBtn = await screen.findByRole('button', { name: /Switch to Standard Send \(0% fee\)/i });
    expect(screen.getByText(/Same chain & same token — standard Send is 0% fee/i)).toBeTruthy();
    fireEvent.click(switchBtn);
    expect(onSwitchToSend).toHaveBeenCalledWith({ chainId: 8453, toAddress: TO_ADDR });
  }, 15_000);

  it('keeps standard Send primary in SendModal and exposes Sweep / Bridge opt-in button', async () => {
    const { SendModal } = await import('../components/dashboard/modals/SendModal');
    const { getChainById } = await import('../lib/chains');
    const baseChain = getChainById(8453)!;
    const onOpenBridge = vi.fn();

    render(
      React.createElement(SendModal, {
        tokens: [
          {
            symbol: 'ETH',
            name: 'Ether',
            balance: '0.5',
            balanceRaw: '0x06f05b59d3b20000',
            decimals: 18,
            contractAddress: 'native',
            coingeckoId: 'ethereum',
          },
        ],
        prices: { ethereum: 3000 },
        defaultChain: baseChain,
        initialTo: TO_ADDR,
        onClose: vi.fn(),
        onOpenBridge,
      })
    );

    // Primary Send CTA & 0% note intact
    await screen.findByRole('button', { name: /Send ETH/i });
    expect(screen.getByText(/ABD takes 0% on sends/i)).toBeTruthy();

    // Secondary opt-in Sweep / Bridge button invokes onOpenBridge with preset
    const bridgeBtn = screen.getByRole('button', { name: /Sweep \/ Bridge to Another Chain/i });
    fireEvent.click(bridgeBtn);
    expect(onOpenBridge).toHaveBeenCalledWith({
      fromChainId: 8453,
      toAddress: TO_ADDR,
      amount: '',
    });
  });
});
