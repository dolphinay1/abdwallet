import { NextResponse } from 'next/server';
import { checkRateLimitAsync } from '@/lib/rate-limit';
import { getCandidateRpcUrls } from '@/lib/rpc-registry';
import { getChainById } from '@/lib/chains';
import { getSpenders, getKnownTokens } from '@/lib/approval-registry';
import { ethers } from 'ethers';

export const dynamic = 'force-dynamic';

const MULTICALL3_ADDRESS = '0xcA11bde05977b3631167028862bE2a173976CA11';
const RPC_TIMEOUT_MS = 8_000;

const ERC20_IFACE = new ethers.Interface([
  'function allowance(address owner, address spender) view returns (uint256)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
]);

const MULTICALL3_IFACE = new ethers.Interface([
  'function aggregate3((address target, bool allowFailure, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[] returnData)',
]);

function safeDecodeUint(hex: string | undefined, fn: 'decimals' | 'allowance', fallback: bigint): bigint {
  if (!hex || hex === '0x') return fallback;
  try {
    return BigInt(ERC20_IFACE.decodeFunctionResult(fn, hex)[0]);
  } catch {
    return fallback;
  }
}

function safeDecodeString(hex: string | undefined, fn: 'symbol', fallback: string): string {
  if (!hex || hex === '0x') return fallback;
  try {
    const val = ERC20_IFACE.decodeFunctionResult(fn, hex)[0];
    return typeof val === 'string' && val.trim() ? val.trim() : fallback;
  } catch {
    return fallback;
  }
}

async function queryMulticall3(rpcUrl: string, calldata: string) {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'eth_call',
      params: [{ to: MULTICALL3_ADDRESS, data: calldata }, 'latest'],
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const payload = await res.json();
  if (payload?.error || typeof payload?.result !== 'string' || payload.result === '0x') {
    throw new Error(payload?.error?.message || 'Empty Multicall3 result');
  }
  const [decoded] = MULTICALL3_IFACE.decodeFunctionResult('aggregate3', payload.result);
  return decoded as Array<{ success: boolean; returnData: string }>;
}

/**
 * Fetches ERC-20 token approvals via a single Multicall3 aggregate3 eth_call.
 * GET /api/approvals?address=0x..&chainId=1
 */
export async function GET(req: Request) {
  const limit = await checkRateLimitAsync(req, 60, 60_000);
  if (!limit.allowed) return limit.response!;

  const { searchParams } = new URL(req.url);
  const address = searchParams.get('address');
  const chainId = Number(searchParams.get('chainId'));

  if (!address || !ethers.isAddress(address) || !chainId || !getChainById(chainId)) {
    return NextResponse.json({ error: 'Valid address and chainId are required' }, { status: 400 });
  }

  const spenders = getSpenders(chainId);
  const tokens = getKnownTokens(chainId);
  if (tokens.length === 0 || spenders.length === 0) {
    return NextResponse.json({ approvals: [] });
  }

  const rpcCandidates = getCandidateRpcUrls(chainId);
  if (rpcCandidates.length === 0) {
    return NextResponse.json({ error: 'Unsupported chain / missing RPC' }, { status: 400 });
  }

  const calls: Array<{ target: string; allowFailure: boolean; callData: string }> = [];
  const tokenMetaIdx: Array<{ decimalsIdx: number; symbolIdx: number }> = [];
  const allowanceIdx: number[][] = [];

  const decimalsData = ERC20_IFACE.encodeFunctionData('decimals');
  const symbolData = ERC20_IFACE.encodeFunctionData('symbol');

  for (const token of tokens) {
    const decimalsIdx = calls.length;
    calls.push({ target: token.address, allowFailure: true, callData: decimalsData });
    const symbolIdx = calls.length;
    calls.push({ target: token.address, allowFailure: true, callData: symbolData });
    tokenMetaIdx.push({ decimalsIdx, symbolIdx });

    const row: number[] = [];
    for (const spender of spenders) {
      row.push(calls.length);
      calls.push({
        target: token.address,
        allowFailure: true,
        callData: ERC20_IFACE.encodeFunctionData('allowance', [address, spender.address]),
      });
    }
    allowanceIdx.push(row);
  }

  const multicallData = MULTICALL3_IFACE.encodeFunctionData('aggregate3', [calls]);

  let results: Array<{ success: boolean; returnData: string }> | null = null;
  for (const rpcUrl of rpcCandidates) {
    try {
      results = await queryMulticall3(rpcUrl, multicallData);
      break;
    } catch {
      continue;
    }
  }

  if (!results) {
    return NextResponse.json({ error: 'All RPC providers failed for approval scan' }, { status: 502 });
  }

  const approvals = [];
  for (let t = 0; t < tokens.length; t++) {
    const token = tokens[t];
    const decEntry = results[tokenMetaIdx[t].decimalsIdx];
    const symEntry = results[tokenMetaIdx[t].symbolIdx];
    const decimals = Number(
      safeDecodeUint(decEntry?.success ? decEntry.returnData : undefined, 'decimals', 18n)
    );
    const tokenSymbol = safeDecodeString(
      symEntry?.success ? symEntry.returnData : undefined,
      'symbol',
      token.symbol
    );

    for (let s = 0; s < spenders.length; s++) {
      const entry = results[allowanceIdx[t][s]];
      const allowance = safeDecodeUint(
        entry?.success ? entry.returnData : undefined,
        'allowance',
        0n
      );
      if (allowance <= 0n) continue;
      const spender = spenders[s];
      approvals.push({
        token: token.address,
        tokenSymbol,
        decimals,
        spender: spender.address,
        spenderName: spender.name,
        allowance: ethers.formatUnits(allowance, decimals),
        isUnlimited: allowance === ethers.MaxUint256,
      });
    }
  }

  return NextResponse.json({ approvals });
}
