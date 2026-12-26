'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ethers } from 'ethers';
import { Loader2, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { fetchApprovals, type TokenApproval } from '@/lib/approvals';
import { CHAINS } from '@/lib/chains';
import { getKnownTokens, getSpenders } from '@/lib/approval-registry';

const APPROVAL_CHAINS = CHAINS.filter((c) => !c.isTestnet && getKnownTokens(c.id).length > 0);

export function ApprovalCheckerTool() {
  const [chainId, setChainId] = useState<number>(1);
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [approvals, setApprovals] = useState<TokenApproval[] | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);

  const runCheck = async (targetAddress?: string, targetChainId?: number) => {
    const addr = (targetAddress ?? address).trim();
    const cid = targetChainId ?? chainId;
    if (!ethers.isAddress(addr)) {
      setError('Enter a valid 0x EVM wallet address.');
      return;
    }
    setError('');
    setLoading(true);
    const t0 = performance.now();
    try {
      const list = await fetchApprovals(addr, cid);
      setApprovals(list);
      setElapsedMs(Math.round(performance.now() - t0));
    } catch {
      setError('Failed to query RPC approvals. Retry in a few seconds.');
    } finally {
      setLoading(false);
    }
  };

  const scannedSpenders = getSpenders(chainId).length;
  const scannedTokens = getKnownTokens(chainId).length;

  return (
    <div className="neu-card p-6 sm:p-8 border border-white/60 space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runCheck();
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <select
          aria-label="EVM Network"
          value={chainId}
          onChange={(e) => {
            setChainId(Number(e.target.value));
            setApprovals(null);
          }}
          className="neu-inset px-4 py-3 text-xs font-bold text-slate-800 bg-transparent outline-none sm:w-44"
        >
          {APPROVAL_CHAINS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="0x... (Wallet address to audit)"
          className="neu-inset flex-1 px-4 py-3 text-xs font-mono text-slate-900 bg-transparent outline-none"
        />

        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-2xl bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          {loading ? 'Checking…' : 'Audit Approvals'}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex items-center gap-2">
          <span className="font-bold">Quick sample:</span>
          <button
            type="button"
            onClick={() => {
              const sample = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
              setAddress(sample);
              setChainId(1);
              void runCheck(sample, 1);
            }}
            className="neu-pill-inset px-3 py-1 font-bold hover:text-slate-950 cursor-pointer"
          >
            Check vitalik.eth (Ethereum)
          </button>
        </div>
        <span className="font-medium">
          Scanning {scannedTokens} major tokens × {scannedSpenders} DEX/bridge routers via batched RPC
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {approvals !== null && (
        <div className="neu-inset p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
              {approvals.length > 0 ? (
                <>
                  <ShieldAlert className="w-4 h-4 text-rose-700" />
                  <span className="text-rose-800">{approvals.length} Active Approval(s) Found</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span className="text-emerald-800">Zero Common Router Approvals Active</span>
                </>
              )}
            </div>
            {elapsedMs !== null && (
              <span className="text-[11px] font-mono text-slate-500">Checked in {elapsedMs}ms</span>
            )}
          </div>

          {approvals.length > 0 && (
            <div className="space-y-2">
              {approvals.map((a) => (
                <div
                  key={`${a.token}-${a.spender}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-white/60 border border-slate-200"
                >
                  <div>
                    <div className="text-xs font-black text-slate-900">
                      {a.symbol} → {a.spenderName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 break-all">
                      Spender: {a.spender}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.unlimited ? (
                      <span className="neu-pill-inset-red px-3 py-1 text-[10px] font-black uppercase tracking-wider">
                        Unlimited Allowance
                      </span>
                    ) : (
                      <span className="neu-pill-inset px-3 py-1 text-[11px] font-mono font-bold text-slate-800">
                        {a.allowance} {a.symbol}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-slate-300/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-medium">
              Need to revoke allowances or isolate new mints with zero approval exposure?
            </span>
            <Link href="/" className="font-black text-slate-900 underline underline-offset-2">
              Open ABD Wallet Dashboard →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
