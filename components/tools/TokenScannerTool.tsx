'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ShieldAlert, ShieldCheck, AlertTriangle, HelpCircle, Loader2, Search } from 'lucide-react';
import { scanToken, scanAddress, scanDApp, type RiskLevel } from '@/lib/security-scan';
import { CHAINS } from '@/lib/chains';

type ScanMode = 'token' | 'address' | 'dapp';

const SUPPORTED_SCAN_CHAINS = CHAINS.filter((c) => !c.isTestnet && c.id <= 600000);

const RISK_META: Record<RiskLevel, { label: string; badgeClass: string; icon: React.ReactNode }> = {
  safe: {
    label: 'Low Risk / No Critical Flags',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    icon: <ShieldCheck className="w-4 h-4 text-emerald-700" />,
  },
  warning: {
    label: 'Caution / Review Flags',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    icon: <AlertTriangle className="w-4 h-4 text-amber-700" />,
  },
  danger: {
    label: 'High Risk / Danger Detected',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    icon: <ShieldAlert className="w-4 h-4 text-rose-700" />,
  },
  unknown: {
    label: 'No Security Data Returned',
    badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
    icon: <HelpCircle className="w-4 h-4 text-slate-600" />,
  },
};

export function TokenScannerTool() {
  const [mode, setMode] = useState<ScanMode>('token');
  const [chainId, setChainId] = useState<number>(1);
  const [input, setInput] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ level: RiskLevel; flags: string[]; target: string; rateLimited?: boolean; source?: string } | null>(null);

  const runScan = async (targetOverride?: string, modeOverride?: ScanMode, chainOverride?: number) => {
    const activeMode = modeOverride ?? mode;
    const activeChain = chainOverride ?? chainId;
    const value = (targetOverride ?? input).trim();
    if (!value) {
      setError('Enter a contract address, wallet address, or dApp URL to scan.');
      return;
    }

    setError('');
    setIsScanning(true);
    try {
      const res =
        activeMode === 'token'
          ? await scanToken(activeChain, value)
          : activeMode === 'address'
            ? await scanAddress(value)
            : await scanDApp(value);
      setResult({ ...res, target: value });
    } catch {
      setError('Scan request failed. Verify the address or URL and try again.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleSample = (sampleMode: ScanMode, sampleValue: string, sampleChain = 1) => {
    setMode(sampleMode);
    setChainId(sampleChain);
    setInput(sampleValue);
    void runScan(sampleValue, sampleMode, sampleChain);
  };

  const placeholder =
    mode === 'token'
      ? '0xdAC17F958D2ee523a2206206994597C13D831ec7 (Token contract 0x...)'
      : mode === 'address'
        ? '0x... (Recipient or spender address)'
        : 'https://app.uniswap.org (Full dApp URL)';

  return (
    <div className="neu-card p-6 sm:p-8 border border-white/60 space-y-6">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['token', 'Token Contract (Honeypot & Tax)'],
            ['address', 'Wallet / Phishing Address'],
            ['dapp', 'dApp Domain Check'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setMode(key);
              setError('');
              setResult(null);
            }}
            className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
              mode === key ? 'bg-[#181B22] text-white' : 'neu-pill-inset text-slate-700 hover:text-slate-950'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runScan();
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        {mode === 'token' && (
          <select
            aria-label="Blockchain network"
            value={chainId}
            onChange={(e) => setChainId(Number(e.target.value))}
            className="neu-inset px-4 py-3 text-xs font-bold text-slate-800 bg-transparent outline-none sm:w-44"
          >
            {SUPPORTED_SCAN_CHAINS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
          className="neu-inset flex-1 px-4 py-3 text-xs font-mono text-slate-900 bg-transparent outline-none"
        />

        <button
          type="submit"
          disabled={isScanning}
          className="px-6 py-3 rounded-2xl bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          {isScanning ? 'Scanning…' : 'Run Scan'}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
        <span className="font-bold">Quick examples:</span>
        <button
          type="button"
          onClick={() => handleSample('token', '0xdAC17F958D2ee523a2206206994597C13D831ec7', 1)}
          className="neu-pill-inset px-3 py-1 font-bold hover:text-slate-950 cursor-pointer"
        >
          Scan USDT (Ethereum)
        </button>
        <button
          type="button"
          onClick={() => handleSample('address', '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045')}
          className="neu-pill-inset px-3 py-1 font-bold hover:text-slate-950 cursor-pointer"
        >
          Scan vitalik.eth
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {result && (
        <div className="neu-inset p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-black ${RISK_META[result.level].badgeClass}`}>
              {RISK_META[result.level].icon}
              <span>{RISK_META[result.level].label}</span>
            </div>
            <span className="text-[11px] font-mono text-slate-600 break-all">{result.target}</span>
          </div>

          {result.flags.length > 0 ? (
            <ul className="space-y-1.5 text-xs font-semibold text-slate-800 list-disc pl-5">
              {result.flags.map((flag) => (
                <li key={flag}>{flag}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-600 font-medium">
              {result.rateLimited
                ? 'Upstream GoPlus rate limit hit on shared edge IP. Try Token Contract mode (backed by Honeypot.is fallback) or retry in a moment.'
                : result.level === 'unknown'
                  ? 'No security report returned for this input. Confirm chain ID or contract verification before interacting.'
                  : `No honeypot, blacklist, phishing, or excessive tax signals reported${result.source ? ` (${result.source})` : ''}.`}
            </p>
          )}

          <div className="pt-2 border-t border-slate-300/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-medium">
              Never sign unfamiliar token approvals with your main cold/primary wallet.
            </span>
            <Link href="/" className="font-black text-slate-900 underline underline-offset-2">
              Test safely with an ABD Burner →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
