import { describe, it, expect } from 'vitest';
import { buildDapps, DAPPS } from '@/components/walletconnect/dapps';

const TREASURY = '0xed7964BE2d4f4818Df90D6c7fCB3356fff54cb3d';

function urlOf(list: ReturnType<typeof buildDapps>, name: string): string {
  const entry = list.find((d) => d.name === name);
  if (!entry) throw new Error(`Missing dApp: ${name}`);
  return entry.url;
}

describe('dapps.ts referral link builder', () => {
  it('returns clean base URLs when no referral env vars are set', () => {
    const list = buildDapps({});
    expect(urlOf(list, 'Lido')).toBe('https://stake.lido.fi');
    expect(urlOf(list, 'Orbiter')).toBe('https://www.orbiter.finance');
    expect(urlOf(list, 'GMX')).toBe('https://app.gmx.io');
    expect(urlOf(list, 'Gains Network')).toBe('https://gains.trade');
    expect(urlOf(list, 'dYdX')).toBe('https://dydx.exchange');
    expect(urlOf(list, 'Hyperliquid')).toBe('https://app.hyperliquid.xyz');
    expect(urlOf(list, 'CoW Swap')).toBe('https://swap.cow.fi');
  });

  it('wires valid EVM treasury addresses for Lido and Orbiter', () => {
    const list = buildDapps({
      lido: TREASURY,
      orbiter: TREASURY,
    });
    expect(urlOf(list, 'Lido')).toBe(`https://stake.lido.fi/?ref=${TREASURY}`);
    expect(urlOf(list, 'Orbiter')).toBe(`https://www.orbiter.finance/?channel=${TREASURY}`);
  });

  it('wires valid referral codes for GMX, Gains, dYdX, Hyperliquid, and CoW Swap', () => {
    const list = buildDapps({
      gmx: 'abdwallet',
      gains: 'abdwallet',
      dydx: 'abdwallet',
      hyperliquid: 'ABDWALLET',
      cow: 'COW-ABD123',
    });
    expect(urlOf(list, 'GMX')).toBe('https://app.gmx.io/trade/?ref=abdwallet');
    expect(urlOf(list, 'Gains Network')).toBe('https://gains.trade/referred?by=abdwallet');
    expect(urlOf(list, 'dYdX')).toBe('https://dydx.trade/r/abdwallet');
    expect(urlOf(list, 'Hyperliquid')).toBe('https://app.hyperliquid.xyz/join/ABDWALLET');
    expect(urlOf(list, 'CoW Swap')).toBe('https://swap.cow.fi/?ref=COW-ABD123');
  });

  it('rejects malformed addresses and invalid/injection referral codes cleanly', () => {
    const list = buildDapps({
      lido: 'not-an-address',
      orbiter: '0x123&evil=1',
      gmx: 'bad-code-with-hyphen',
      gains: 'bad code',
      dydx: 'a/b',
      hyperliquid: 'x?y=1',
      cow: 'a&b=2',
    });
    expect(urlOf(list, 'Lido')).toBe('https://stake.lido.fi');
    expect(urlOf(list, 'Orbiter')).toBe('https://www.orbiter.finance');
    expect(urlOf(list, 'GMX')).toBe('https://app.gmx.io');
    expect(urlOf(list, 'Gains Network')).toBe('https://gains.trade');
    expect(urlOf(list, 'dYdX')).toBe('https://dydx.exchange');
    expect(urlOf(list, 'Hyperliquid')).toBe('https://app.hyperliquid.xyz');
    expect(urlOf(list, 'CoW Swap')).toBe('https://swap.cow.fi');

    const longGmx = buildDapps({ gmx: 'a'.repeat(21) });
    expect(urlOf(longGmx, 'GMX')).toBe('https://app.gmx.io');
  });

  it('keeps DAPPS structurally valid with unique https URLs and Hyperliquid under Perps', () => {
    const urls = DAPPS.map((d) => d.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const u of urls) {
      expect(u.startsWith('https://')).toBe(true);
    }
    const hl = DAPPS.find((d) => d.name === 'Hyperliquid');
    expect(hl?.tag).toBe('Perps');
  });
});
