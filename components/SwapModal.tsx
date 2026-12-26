'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Check, ArrowDownUp, Zap, AlertTriangle } from 'lucide-react';
import { Button, Input } from '@heroui/react';
import { upperEn } from '@/lib/text';
import { useWallet } from '@/context/WalletContext';
import { CHAINS, Chain } from '@/lib/chains';
import { ephemeralSign } from '@/lib/signer';
import { ledgerSign, LedgerEntry } from '@/lib/ledger';
import { getProvider } from '@/lib/provider';
import { fetchTokenBalances } from '@/lib/tokens';
import { loadContacts, type Contact } from '@/lib/address-book';
import { ethers } from 'ethers';
import { scanToken, scanAddress, type TokenRisk, type AddressRisk, riskColor, riskBg } from '@/lib/security-scan';
import type { TokenBalance } from '@/components/dashboard/types';

// LiFi-supported chain IDs that we also have in CHAINS
const SWAP_CHAIN_IDS = new Set([1, 10, 56, 137, 324, 8453, 42161, 43114, 59144, 81457, 534352]);
const SWAP_CHAINS = CHAINS.filter(c => SWAP_CHAIN_IDS.has(c.id) && !c.isTestnet);

// ERC-20 approve ABI (minimal)
const ERC20_APPROVE_ABI = [
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
];

const ZERO_ADDR = ethers.ZeroAddress;
const BRIDGE_RESERVE_GAS_LIMIT = 350_000n;

interface LifiToken {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoURI?: string;
  chainId: number;
}

interface LifiQuote {
  action: {
    fromToken: LifiToken;
    toToken: LifiToken;
    fromAmount: string;
    slippage: number;
    toAddress?: string;
  };
  estimate: {
    toAmount: string;
    approvalAddress?: string;
    executionDuration: number;
    gasCosts: Array<{ amountUSD: string }>;
  };
  transactionRequest?: {
    to: string;
    data: string;
    value: string;
    gasLimit?: string;
    gasPrice?: string;
    chainId: number;
  };
}

type SwapStatus = 'idle' | 'quoting' | 'approving' | 'confirm' | 'signing' | 'sending' | 'done' | 'error';

export interface SwapModalProps {
  onClose: () => void;
  activeLedger?: LedgerEntry | null;
  initialMode?: 'swap' | 'bridge';
  initialFromChainId?: number;
  initialToAddress?: string;
  initialAmount?: string;
  onSwitchToSend?: (preset?: { chainId?: number; toAddress?: string }) => void;
}

function pickDefaultToChain(fromChainId: number): Chain {
  if (fromChainId !== 8453) {
    const base = SWAP_CHAINS.find(c => c.id === 8453);
    if (base) return base;
  }
  const arb = SWAP_CHAINS.find(c => c.id === 42161 && c.id !== fromChainId);
  if (arb) return arb;
  return SWAP_CHAINS.find(c => c.id !== fromChainId) ?? SWAP_CHAINS[0];
}

function trimDecimalString(raw: string, maxDecimals = 8): string {
  if (!raw.includes('.')) return raw;
  const [whole, frac] = raw.split('.');
  const sliced = frac.slice(0, maxDecimals).replace(/0+$/, '');
  return sliced ? `${whole}.${sliced}` : whole;
}

function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function TokenPicker({ chainId, value, onChange, label, onTokensLoaded }: {
  chainId: number;
  value: LifiToken | null;
  onChange: (t: LifiToken) => void;
  label: string;
  onTokensLoaded?: (list: LifiToken[]) => void;
}) {
  const [tokens, setTokens] = useState<LifiToken[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const onLoadedRef = useRef(onTokensLoaded);
  onLoadedRef.current = onTokensLoaded;

  useEffect(() => {
    if (!chainId) return;
    let active = true;
    setLoading(true);
    fetch(`/api/swap?action=tokens&chainId=${chainId}`)
      .then(r => r.json())
      .then(d => {
        if (!active) return;
        const list: LifiToken[] = (d.tokens?.[chainId] ?? []).slice(0, 200);
        setTokens(list);
        onLoadedRef.current?.(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [chainId]);

  const filtered = search
    ? tokens.filter(t =>
        t.symbol.toLowerCase().includes(search.toLowerCase()) ||
        t.name.toLowerCase().includes(search.toLowerCase())
      ).slice(0, 40)
    : tokens.slice(0, 40);

  const box: React.CSSProperties = {
    background: '#e4e6ee', borderRadius: '1rem',
    padding: '10px 14px', boxShadow: 'inset 3px 3px 6px rgba(166,177,198,0.5), inset -3px -3px 6px rgba(255,255,255,0.9)',
    display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
    width: '100%',
    border: 'none',
  };

  return (
    <div style={{ position: 'relative' }}>
      <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>{label}</p>
      <button type="button" onClick={() => setOpen(o => !o)} style={box}>
        {value ? (
          <>
            {value.logoURI && (
              <img src={value.logoURI} alt={value.symbol} width={24} height={24} style={{ borderRadius: '50%', flexShrink: 0 }} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
            )}
            <span style={{ color: '#23262b', fontSize: 14, fontWeight: 700 }}>{value.symbol}</span>
            <span style={{ color: '#8a8f98', fontSize: 11, flex: 1, textAlign: 'left' }}>{value.name}</span>
          </>
        ) : (
          <span style={{ color: '#8a8f98', fontSize: 13 }}>{loading ? 'Loading tokens…' : 'Select token'}</span>
        )}
        <span className="material-symbols-outlined" style={{ fontSize: 16, color: '#8a8f98', marginLeft: 'auto' }}>expand_more</span>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 300,
          background: '#e4e6ee', boxShadow: '9px 9px 18px rgba(166,177,198,0.55), -9px -9px 18px rgba(255,255,255,0.9)',
          borderRadius: '1rem', marginTop: 8, maxHeight: 280, overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
        }}>
          <div style={{ padding: '10px 12px', borderBottom: '1px solid rgba(166,177,198,0.06)' }}>
            <div className="neu-pill-inset" style={{ display: 'flex', alignItems: 'center', padding: '6px 14px', borderRadius: 9999 }}>
              <input
                autoFocus
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search symbol or name…"
                className="sf-bold"
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#1e293b',
                }}
              />
            </div>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtered.length === 0 && (
              <p style={{ color: '#8a8f98', fontSize: 12, textAlign: 'center', padding: '16px 0' }}>{loading ? 'Loading…' : 'No results'}</p>
            )}
            {filtered.map(t => (
              <button
                type="button"
                key={`${t.chainId}-${t.address}`}
                onClick={() => { onChange(t); setOpen(false); setSearch(''); }}
                style={{ width: '100%', background: 'none', border: 'none', padding: '9px 14px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left' }}
                onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(166,177,198,0.04)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'none'; }}
              >
                {t.logoURI && (
                  <img src={t.logoURI} alt={t.symbol} width={22} height={22} style={{ borderRadius: '50%', flexShrink: 0 }} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                )}
                <span style={{ color: '#23262b', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{t.symbol}</span>
                <span style={{ color: '#8a8f98', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function SwapModal({
  onClose,
  activeLedger,
  initialMode = 'swap',
  initialFromChainId,
  initialToAddress = '',
  initialAmount = '',
  onSwitchToSend,
}: SwapModalProps) {
  const wallet = useWallet();

  const resolvedInitialFrom =
    SWAP_CHAINS.find(c => c.id === initialFromChainId) ?? SWAP_CHAINS[0];
  const resolvedInitialTo = pickDefaultToChain(resolvedInitialFrom.id);

  const [mode, setMode] = useState<'swap' | 'bridge'>(initialMode);
  const [fromChain, setFromChain] = useState<Chain>(resolvedInitialFrom);
  const [toChain, setToChain] = useState<Chain>(resolvedInitialTo);
  const [fromToken, setFromToken] = useState<LifiToken | null>(null);
  const [toToken, setToToken] = useState<LifiToken | null>(null);
  const [amount, setAmount] = useState(initialAmount);
  const [useCustomRecipient, setUseCustomRecipient] = useState(
    initialMode === 'bridge' || Boolean(initialToAddress.trim())
  );
  const [toAddress, setToAddress] = useState(initialToAddress);
  const [contacts] = useState<Contact[]>(() => loadContacts());
  const [contactOpen, setContactOpen] = useState(false);

  const [sourceBalances, setSourceBalances] = useState<TokenBalance[]>([]);
  const [maxLoading, setMaxLoading] = useState(false);

  const [quote, setQuote] = useState<LifiQuote | null>(null);
  const [status, setStatus] = useState<SwapStatus>('idle');
  const [errMsg, setErrMsg] = useState('');
  const [txHash, setTxHash] = useState('');
  const [approveTxHash, setApproveTxHash] = useState('');
  const [fromTokenRisk, setFromTokenRisk] = useState<TokenRisk | null>(null);
  const [toTokenRisk, setToTokenRisk] = useState<TokenRisk | null>(null);
  const [addrRisk, setAddrRisk] = useState<AddressRisk | null>(null);
  const [riskDismissed, setRiskDismissed] = useState(false);

  const sourceBalancesRef = useRef<TokenBalance[]>([]);
  sourceBalancesRef.current = sourceBalances;
  const fromTokenRef = useRef<LifiToken | null>(null);
  fromTokenRef.current = fromToken;
  const toTokenRef = useRef<LifiToken | null>(null);
  toTokenRef.current = toToken;
  const modeRef = useRef<'swap' | 'bridge'>(mode);
  modeRef.current = mode;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && status !== 'signing' && status !== 'sending' && status !== 'approving') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, status]);

  // Reset tokens when chains change
  useEffect(() => { setFromToken(null); }, [fromChain.id]);
  useEffect(() => { setToToken(null); }, [toChain.id]);

  // Load live source balances for MAX button & smart default token selection
  useEffect(() => {
    if (!wallet.activeAddress) {
      setSourceBalances([]);
      return;
    }
    let active = true;
    fetchTokenBalances(wallet.activeAddress, fromChain.id)
      .then((list) => {
        if (active) setSourceBalances(list);
      })
      .catch(() => {
        if (active) setSourceBalances([]);
      });
    return () => { active = false; };
  }, [fromChain.id, wallet.activeAddress]);

  const handleFromTokensLoaded = useCallback((list: LifiToken[]) => {
    if (list.length === 0 || fromTokenRef.current) return;
    const bals = sourceBalancesRef.current;
    const withBal = list.find(t => {
      const isNative = t.address.toLowerCase() === ZERO_ADDR;
      const match = bals.find(b =>
        isNative
          ? b.contractAddress === 'native'
          : b.contractAddress?.toLowerCase() === t.address.toLowerCase()
      );
      return match && parseFloat(match.balance || '0') > 0;
    });
    const native = list.find(t => t.address.toLowerCase() === ZERO_ADDR);
    setFromToken(withBal ?? native ?? list[0]);
  }, []);

  const handleToTokensLoaded = useCallback((list: LifiToken[]) => {
    if (list.length === 0 || toTokenRef.current) return;
    const usdc = list.find(t => t.symbol.toUpperCase() === 'USDC');
    const native = list.find(t => t.address.toLowerCase() === ZERO_ADDR);
    if (modeRef.current === 'bridge') {
      setToToken(usdc ?? native ?? list[0]);
      return;
    }
    const isFromNative = !fromTokenRef.current || fromTokenRef.current.address.toLowerCase() === ZERO_ADDR;
    setToToken(isFromNative ? (usdc ?? native ?? list[0]) : (native ?? usdc ?? list[0]));
  }, []);

  // Scan tokens for security risks when selected
  useEffect(() => {
    setFromTokenRisk(null); setRiskDismissed(false);
    if (!fromToken || fromToken.address === ZERO_ADDR) return;
    scanToken(fromChain.id, fromToken.address).then(setFromTokenRisk).catch(() => {});
  }, [fromToken?.address, fromChain.id]);

  useEffect(() => {
    setToTokenRisk(null); setRiskDismissed(false);
    if (!toToken || toToken.address === ZERO_ADDR) return;
    scanToken(toChain.id, toToken.address).then(setToTokenRisk).catch(() => {});
  }, [toToken?.address, toChain.id]);

  // Scan custom destination address with GoPlus
  useEffect(() => {
    setAddrRisk(null);
    setRiskDismissed(false);
    const trimmed = toAddress.trim();
    if (!useCustomRecipient || !ethers.isAddress(trimmed)) return;
    const timer = setTimeout(() => {
      scanAddress(trimmed).then(setAddrRisk).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [toAddress, useCustomRecipient]);

  const handleModeSwitch = (nextMode: 'swap' | 'bridge') => {
    setMode(nextMode);
    setErrMsg('');
    if (nextMode === 'bridge') {
      setUseCustomRecipient(true);
      if (toChain.id === fromChain.id) {
        setToChain(pickDefaultToChain(fromChain.id));
      }
    } else if (!toAddress.trim()) {
      setUseCustomRecipient(false);
    }
  };

  // Match selected fromToken balance on source chain
  const matchedBalance = fromToken
    ? sourceBalances.find(b =>
        fromToken.address.toLowerCase() === ZERO_ADDR
          ? b.contractAddress === 'native'
          : b.contractAddress?.toLowerCase() === fromToken.address.toLowerCase()
      )
    : undefined;
  const fromBalStr = matchedBalance?.balance ?? '0';
  const fromBalNum = parseFloat(fromBalStr) || 0;

  const handleMax = async () => {
    if (!fromToken || !matchedBalance || fromBalNum <= 0) return;
    setErrMsg('');
    const isNative = fromToken.address.toLowerCase() === ZERO_ADDR;
    if (!isNative) {
      setAmount(trimDecimalString(fromBalStr, Math.min(fromToken.decimals, 8)));
      return;
    }

    setMaxLoading(true);
    try {
      const balWei = ethers.parseUnits(fromBalStr, fromToken.decimals);
      let feePrice = ethers.parseUnits('1.5', 'gwei');
      try {
        const feeData = await getProvider(fromChain.id).getFeeData();
        feePrice = feeData.maxFeePerGas ?? feeData.gasPrice ?? feePrice;
      } catch {
        // Use conservative fallback fee estimate when RPC fee fetch fails
      }
      const gasReserve = (feePrice * BRIDGE_RESERVE_GAS_LIMIT * 13n) / 10n;
      const spendable = balWei - gasReserve;
      if (spendable <= 0n) {
        setErrMsg('Balance is too low to cover network gas for bridging');
        return;
      }
      setAmount(trimDecimalString(ethers.formatUnits(spendable, fromToken.decimals), 8));
    } catch {
      setErrMsg('Could not calculate MAX amount');
    } finally {
      setMaxLoading(false);
    }
  };

  const trimmedToAddr = toAddress.trim();
  const hasInvalidToAddress = useCustomRecipient && trimmedToAddr.length > 0 && !ethers.isAddress(trimmedToAddr);
  const effectiveRecipient = useCustomRecipient && trimmedToAddr ? trimmedToAddr : (wallet.activeAddress ?? '');
  const isExternalRecipient = Boolean(
    effectiveRecipient &&
    wallet.activeAddress &&
    effectiveRecipient.toLowerCase() !== wallet.activeAddress.toLowerCase()
  );
  const matchedContact = isExternalRecipient
    ? contacts.find(c => c.address.toLowerCase() === effectiveRecipient.toLowerCase())
    : undefined;

  // Rule 3: Never route same-chain + same-token through LI.FI
  const isSameChainSameToken = Boolean(
    fromToken &&
    toToken &&
    fromChain.id === toChain.id &&
    fromToken.address.toLowerCase() === toToken.address.toLowerCase()
  );
  const isZkSync = fromChain.id === 324 || toChain.id === 324;
  const isBridgeAction = mode === 'bridge' || isExternalRecipient || fromChain.id !== toChain.id;

  const getQuote = useCallback(async () => {
    if (!fromToken || !toToken || !amount || !wallet.activeAddress) return;
    if (isSameChainSameToken) {
      setErrMsg('Same chain and same token — use standard Send (0% fee)');
      return;
    }
    if (hasInvalidToAddress) {
      setErrMsg('Invalid destination address');
      return;
    }

    let fromAmountWei: string;
    try {
      const parsed = ethers.parseUnits(amount.trim(), fromToken.decimals);
      if (parsed <= 0n) {
        setErrMsg('Invalid amount');
        return;
      }
      fromAmountWei = parsed.toString();
    } catch {
      setErrMsg('Invalid amount');
      return;
    }

    setStatus('quoting'); setErrMsg(''); setQuote(null);

    try {
      const params = new URLSearchParams({
        action: 'quote',
        fromChain: fromChain.id.toString(),
        toChain: toChain.id.toString(),
        fromToken: fromToken.address,
        toToken: toToken.address,
        fromAmount: fromAmountWei,
        fromAddress: wallet.activeAddress,
      });
      if (useCustomRecipient && trimmedToAddr) {
        params.set('toAddress', trimmedToAddr);
      }
      const res = await fetch(`/api/swap?${params}`);
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error ?? 'Quote failed');
      setQuote(data);
      setStatus('confirm');
    } catch (e: unknown) {
      setErrMsg(e instanceof Error ? e.message : 'Quote failed');
      setStatus('error');
    }
  }, [
    fromToken, toToken, amount, wallet.activeAddress, fromChain.id, toChain.id,
    isSameChainSameToken, hasInvalidToAddress, useCustomRecipient, trimmedToAddr,
  ]);

  const executeSwap = async () => {
    if (!quote?.transactionRequest || !wallet.activeAddress || (!wallet.scatteredKeyStore && !activeLedger)) return;
    const tx = quote.transactionRequest;

    const provider = getProvider(fromChain.id);
    let nextNonce: number;
    let maxFeePerGas: bigint;
    let maxPriorityFeePerGas: bigint;
    try {
      const [fetchedNonce, feeData] = await Promise.all([
        provider.getTransactionCount(wallet.activeAddress, 'latest'),
        provider.getFeeData(),
      ]);
      nextNonce = fetchedNonce;
      const fallbackGas = tx.gasPrice ? BigInt(tx.gasPrice) : ethers.parseUnits('1.5', 'gwei');
      maxPriorityFeePerGas = feeData.maxPriorityFeePerGas ?? ethers.parseUnits('0.1', 'gwei');
      maxFeePerGas = feeData.maxFeePerGas ?? (feeData.gasPrice ? (feeData.gasPrice * 12n) / 10n : fallbackGas);
      if (maxFeePerGas < maxPriorityFeePerGas) maxFeePerGas = maxPriorityFeePerGas;
    } catch (e: unknown) {
      setErrMsg(e instanceof Error ? e.message.slice(0, 140) : 'Failed to load fee data');
      setStatus('error');
      return;
    }

    // Check if ERC-20 approval needed
    const isNativeFrom = fromToken?.address === ZERO_ADDR;
    if (!isNativeFrom && quote.estimate.approvalAddress && fromToken) {
      setStatus('approving');
      try {
        const erc20 = new ethers.Contract(fromToken.address, ERC20_APPROVE_ABI, provider);
        const allowance: bigint = await erc20.allowance(wallet.activeAddress, quote.estimate.approvalAddress);
        const needed = BigInt(quote.action.fromAmount);
        if (allowance < needed) {
          const approveTx = await erc20.approve.populateTransaction(quote.estimate.approvalAddress, ethers.MaxUint256);
          let approveGasLimit = 80000n;
          try {
            const est = await provider.estimateGas({ from: wallet.activeAddress, to: fromToken.address, data: approveTx.data });
            approveGasLimit = (est * 12n) / 10n;
          } catch {}
          const approveTxRequest: ethers.TransactionRequest = {
            to: fromToken.address,
            data: approveTx.data,
            chainId: fromChain.id,
            nonce: nextNonce,
            gasLimit: approveGasLimit,
            maxFeePerGas,
            maxPriorityFeePerGas,
          };
          const signedApprove = activeLedger
            ? await ledgerSign(activeLedger.derivationPath, { ...approveTxRequest, from: wallet.activeAddress })
            : await ephemeralSign(wallet.scatteredKeyStore!, approveTxRequest);
          const approveSent = await provider.send('eth_sendRawTransaction', [signedApprove]);
          if (approveSent && typeof approveSent === 'object') {
            const msg = (approveSent as Record<string, unknown>).message;
            throw new Error(typeof msg === 'string' ? msg : 'Approve failed');
          }
          setApproveTxHash(typeof approveSent === 'string' ? approveSent : '');
          nextNonce += 1;
          await new Promise(r => setTimeout(r, 12000));
          try {
            const pendingNonce = await provider.getTransactionCount(wallet.activeAddress, 'pending');
            nextNonce = Math.max(pendingNonce, nextNonce);
          } catch {}
        }
      } catch (e: unknown) {
        setErrMsg(e instanceof Error ? e.message : 'Approval failed');
        setStatus('error');
        return;
      }
    }

    setStatus('signing');
    try {
      const swapTxRequest: ethers.TransactionRequest = {
        to: tx.to,
        data: tx.data,
        value: tx.value ? BigInt(tx.value) : 0n,
        chainId: tx.chainId || fromChain.id,
        nonce: nextNonce,
        gasLimit: tx.gasLimit ? (BigInt(tx.gasLimit) * 12n) / 10n : 350000n,
        maxFeePerGas,
        maxPriorityFeePerGas,
      };
      const signed = activeLedger
        ? await ledgerSign(activeLedger.derivationPath, { ...swapTxRequest, from: wallet.activeAddress })
        : await ephemeralSign(wallet.scatteredKeyStore!, swapTxRequest);
      setStatus('sending');
      const result = await provider.send('eth_sendRawTransaction', [signed]);
      if (result && typeof result === 'object') {
        const msg = (result as Record<string, unknown>).message;
        throw new Error(typeof msg === 'string' ? msg : JSON.stringify(result));
      }
      setTxHash(typeof result === 'string' ? result : '');
      setStatus('done');
    } catch (e: unknown) {
      setErrMsg(e instanceof Error ? e.message.slice(0, 140) : 'Swap failed');
      setStatus('error');
    }
  };

  const toAmountDisplay = quote
    ? Number(ethers.formatUnits(quote.estimate.toAmount, toToken?.decimals ?? 18)).toFixed(6)
    : '';
  const gasCostUSD = quote?.estimate.gasCosts?.[0]?.amountUSD;
  const durationSec = quote?.estimate.executionDuration ?? 0;

  const isBusy = status === 'quoting' || status === 'approving' || status === 'signing' || status === 'sending';

  const box: React.CSSProperties = { background: '#e4e6ee', borderRadius: '1rem', padding: '14px 16px', boxShadow: 'inset 4px 4px 8px rgba(166,177,198,0.5), inset -4px -4px 8px rgba(255,255,255,0.9)' };

  return (
    <div onClick={e => { if (e.target === e.currentTarget && !isBusy) onClose(); }}
      className="popup-backdrop"
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(228,230,238,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="popup-enter" style={{ background: '#e4e6ee', boxShadow: '9px 9px 18px rgba(166,177,198,0.55), -9px -9px 18px rgba(255,255,255,0.9)', borderRadius: '2rem', width: 440, maxWidth: '94vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '22px 24px 14px', borderBottom: '1px solid rgba(166,177,198,0.07)', flexShrink: 0 }}>
          <div>
            <span className="sf-display-black" style={{ color: '#1e293b', fontSize: 20, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
              {mode === 'bridge' ? 'Sweep / Bridge' : 'Swap'}
            </span>
            <span className="sf-bold" style={{ color: '#64748b', fontSize: 11, fontWeight: 700, marginLeft: 10, letterSpacing: '0.06em' }}>via LiFi</span>
          </div>
          <Button isIconOnly size="sm" variant="flat" radius="lg" isDisabled={isBusy} onPress={onClose} className="text-[#23262b]">
            <X size={18} />
          </Button>
        </div>

        <div style={{ overflowY: 'auto', flex: 1, padding: '16px 24px 20px' }}>

          {/* ── Done ── */}
          {status === 'done' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '24px 0' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(43,45,51,0.1)', border: '2px solid rgba(43,45,51,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Check size={28} style={{ color: '#2b2d33' }} />
              </div>
              <span className="russo-one-regular" style={{ color: '#23262b', fontSize: 20, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                {isBridgeAction ? 'Bridge Sent!' : 'Swap Sent!'}
              </span>
              {isExternalRecipient && (
                <p className="sf-bold" style={{ color: '#64748b', fontSize: 11, margin: 0, textAlign: 'center' }}>
                  To: {matchedContact ? `${matchedContact.name} (${shortAddr(effectiveRecipient)})` : shortAddr(effectiveRecipient)} on {toChain.name}
                </p>
              )}
              <span style={{ color: '#23262b', fontSize: 9, fontFamily: "var(--font-sf-mono), 'SF Mono', monospace", wordBreak: 'break-all', textAlign: 'center' }}>{txHash}</span>
              <a href={`${fromChain.explorerUrl}/tx/${txHash}`} target="_blank" rel="noopener noreferrer"
                style={{ color: '#2b2d33', fontSize: 12, fontWeight: 700 }}>
                View on Explorer ↗
              </a>
              {approveTxHash && (
                <p style={{ color: '#8a8f98', fontSize: 10, textAlign: 'center' }}>Approve TX: {approveTxHash.slice(0, 20)}…</p>
              )}
              <Button variant="bordered" radius="lg" onPress={onClose} className="mt-2 px-7 russo-one-regular text-[#8a8f98]">
                {upperEn('Close')}
              </Button>
            </div>
          )}

          {/* ── Busy spinner ── */}
          {(status === 'quoting' || status === 'approving' || status === 'signing' || status === 'sending') && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '32px 0' }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', border: '3px solid rgba(43,45,51,0.15)', borderTopColor: '#2b2d33', animation: 'spin 0.9s linear infinite' }} />
              <span style={{ color: '#23262b', fontSize: 13, fontWeight: 700 }}>
                {status === 'quoting' ? 'Getting best route…'
                  : status === 'approving' ? 'Approving token spend…'
                  : status === 'signing' ? (activeLedger ? 'Check your Ledger and confirm…' : 'Signing transaction…')
                  : isBridgeAction ? 'Broadcasting bridge…' : 'Broadcasting swap…'}
              </span>
            </div>
          )}

          {/* ── Idle / form ── */}
          {status === 'idle' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Mode Switcher */}
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  padding: 4,
                  borderRadius: '1rem',
                  background: '#e4e6ee',
                  boxShadow: 'inset 3px 3px 6px rgba(166,177,198,0.45), inset -3px -3px 6px rgba(255,255,255,0.85)',
                }}
              >
                {([
                  { id: 'swap', label: 'Swap' },
                  { id: 'bridge', label: 'Sweep / Bridge' },
                ] as const).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleModeSwitch(tab.id)}
                    className="sf-display-black"
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '0.75rem',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 900,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      background: mode === tab.id ? '#2b2d33' : 'transparent',
                      color: mode === tab.id ? '#f5f6fa' : '#64748b',
                      transition: 'all 0.15s',
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* From chain */}
              <div style={box}>
                <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8 }}>From chain</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {SWAP_CHAINS.map(c => (
                    <button type="button" key={c.id} onClick={() => setFromChain(c)}
                      style={{ padding: '5px 10px', borderRadius: 20, fontSize: 10, fontWeight: 700, cursor: 'pointer', border: c.id === fromChain.id ? '1.5px solid #2b2d33' : '1px solid rgba(166,177,198,0.08)', background: c.id === fromChain.id ? '#2b2d33' : 'transparent', color: c.id === fromChain.id ? '#f5f6fa' : '#8a8f98', transition: 'all 0.15s' }}>
                      {c.shortName}
                    </button>
                  ))}
                </div>
              </div>

              {/* From token */}
              <TokenPicker
                chainId={fromChain.id}
                value={fromToken}
                onChange={setFromToken}
                label="You Pay"
                onTokensLoaded={handleFromTokensLoaded}
              />

              {/* Amount */}
              <div style={box}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.12em', margin: 0 }}>Amount</p>
                  {fromToken && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400 }}>
                        Bal: {fromBalNum > 0 && fromBalNum < 0.000001 ? '< 0.000001' : trimDecimalString(fromBalStr, 6)} {fromToken.symbol}
                      </span>
                      <button
                        type="button"
                        onClick={handleMax}
                        disabled={maxLoading || fromBalNum <= 0}
                        className="russo-one-regular"
                        style={{
                          fontSize: 9,
                          fontWeight: 400,
                          color: '#2b2d33',
                          background: 'rgba(43,45,51,0.08)',
                          border: '1px solid rgba(43,45,51,0.2)',
                          borderRadius: 6,
                          padding: '2px 7px',
                          cursor: maxLoading || fromBalNum <= 0 ? 'not-allowed' : 'pointer',
                          opacity: maxLoading || fromBalNum <= 0 ? 0.5 : 1,
                          textTransform: 'uppercase',
                        }}
                      >
                        {maxLoading ? '…' : 'Max'}
                      </button>
                    </div>
                  )}
                </div>
                <Input
                  type="number"
                  variant="flat"
                  value={amount}
                  onValueChange={setAmount}
                  placeholder="0.0"
                  classNames={{
                    base: 'bg-transparent',
                    inputWrapper: 'bg-transparent shadow-none border-0 px-0 h-auto min-w-0',
                    input: 'text-[20px] font-black text-[#23262b]',
                  }}
                />
              </div>

              {/* Swap icon */}
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <Button
                  isIconOnly
                  radius="full"
                  variant="bordered"
                  onPress={() => {
                    const tmpChain = fromChain; setFromChain(toChain); setToChain(tmpChain);
                    const tmpToken = fromToken; setFromToken(toToken); setToToken(tmpToken);
                  }}
                  className="h-9 w-9 min-w-0 border-[rgba(43,45,51,0.18)] bg-[rgba(43,45,51,0.07)] text-[#2b2d33]"
                >
                  <ArrowDownUp size={16} />
                </Button>
              </div>

              {/* To chain */}
              <div style={box}>
                <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8 }}>To chain</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {SWAP_CHAINS.map(c => (
                    <button type="button" key={c.id} onClick={() => setToChain(c)}
                      style={{ padding: '5px 10px', borderRadius: 20, fontSize: 10, fontWeight: 700, cursor: 'pointer', border: c.id === toChain.id ? '1.5px solid #2b2d33' : '1px solid rgba(166,177,198,0.08)', background: c.id === toChain.id ? '#2b2d33' : 'transparent', color: c.id === toChain.id ? '#f5f6fa' : '#8a8f98', transition: 'all 0.15s' }}>
                      {c.shortName}
                    </button>
                  ))}
                </div>
              </div>

              {/* To token */}
              <TokenPicker
                chainId={toChain.id}
                value={toToken}
                onChange={setToToken}
                label="You Receive"
                onTokensLoaded={handleToTokensLoaded}
              />

              {/* Destination Wallet (always shown in bridge mode, opt-in toggle in swap mode) */}
              {mode === 'swap' && !useCustomRecipient ? (
                <button
                  type="button"
                  onClick={() => setUseCustomRecipient(true)}
                  className="sf-bold"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#64748b',
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    cursor: 'pointer',
                    alignSelf: 'flex-start',
                    padding: '2px 4px',
                  }}
                >
                  + Send to another wallet
                </button>
              ) : (
                <div style={{ ...box, position: 'relative' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.12em', margin: 0 }}>
                      Destination Wallet (Main Wallet / Recipient)
                    </p>
                    {contacts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setContactOpen(o => !o)}
                        className="russo-one-regular"
                        style={{
                          fontSize: 8.5,
                          color: '#2b2d33',
                          background: 'rgba(43,45,51,0.08)',
                          border: '1px solid rgba(43,45,51,0.2)',
                          borderRadius: 6,
                          padding: '2px 6px',
                          cursor: 'pointer',
                          textTransform: 'uppercase',
                        }}
                      >
                        Contacts
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={toAddress}
                    onChange={(e) => {
                      setToAddress(e.target.value);
                      setContactOpen(false);
                    }}
                    placeholder="0x... (leave blank for this wallet)"
                    autoComplete="off"
                    style={{
                      width: '100%',
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      color: hasInvalidToAddress ? '#b91c1c' : '#23262b',
                      fontSize: 12,
                      fontFamily: "var(--font-sf-mono), 'SF Mono', monospace",
                    }}
                  />
                  {hasInvalidToAddress && (
                    <p style={{ color: '#b91c1c', fontSize: 10, margin: '6px 0 0', fontWeight: 600 }}>
                      Invalid destination address
                    </p>
                  )}
                  {contactOpen && contacts.length > 0 && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        right: 0,
                        zIndex: 310,
                        background: '#e4e6ee',
                        border: '1px solid rgba(166,177,198,0.18)',
                        borderRadius: '1rem',
                        maxHeight: 170,
                        overflowY: 'auto',
                        boxShadow: '9px 9px 18px rgba(166,177,198,0.55), -9px -9px 18px rgba(255,255,255,0.9)',
                      }}
                    >
                      {contacts.map(c => (
                        <button
                          type="button"
                          key={c.id}
                          onClick={() => {
                            setToAddress(c.address);
                            setContactOpen(false);
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2,
                            padding: '8px 12px',
                            width: '100%',
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#23262b' }}>{c.name}</span>
                          <span style={{ fontSize: 10, color: '#8a8f98', fontFamily: "var(--font-sf-mono), 'SF Mono', monospace" }}>
                            {shortAddr(c.address)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Rule 3 UI Guard: Same chain + same token */}
              {isSameChainSameToken && (
                <div
                  style={{
                    background: 'rgba(43,45,51,0.06)',
                    border: '1px solid rgba(43,45,51,0.18)',
                    borderRadius: '1rem',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <p className="sf-bold" style={{ color: '#1e293b', fontSize: 11, margin: 0, lineHeight: 1.4 }}>
                    Same chain &amp; same token — standard Send is 0% fee (no bridge needed).
                  </p>
                  {onSwitchToSend && (
                    <button
                      type="button"
                      onClick={() =>
                        onSwitchToSend({
                          chainId: fromChain.id,
                          toAddress: ethers.isAddress(trimmedToAddr) ? trimmedToAddr : undefined,
                        })
                      }
                      className="sf-display-black"
                      style={{
                        background: '#2b2d33',
                        color: '#f5f6fa',
                        border: 'none',
                        borderRadius: '0.75rem',
                        padding: '9px 12px',
                        fontSize: 10,
                        fontWeight: 900,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        cursor: 'pointer',
                      }}
                    >
                      Switch to Standard Send (0% fee)
                    </button>
                  )}
                </div>
              )}

              {errMsg && <p style={{ color: '#b91c1c', fontSize: 12, margin: 0 }}>{errMsg}</p>}

              {/* Token & destination address security risk warnings */}
              {!riskDismissed && (() => {
                const risks: { label: string; flags: string[]; level: 'danger' | 'warning' }[] = [];
                if (fromTokenRisk && fromTokenRisk.level !== 'safe' && fromTokenRisk.level !== 'unknown' && fromTokenRisk.flags.length > 0) {
                  risks.push({ label: `From token (${fromToken?.symbol})`, flags: fromTokenRisk.flags, level: fromTokenRisk.level as 'danger' | 'warning' });
                }
                if (toTokenRisk && toTokenRisk.level !== 'safe' && toTokenRisk.level !== 'unknown' && toTokenRisk.flags.length > 0) {
                  risks.push({ label: `To token (${toToken?.symbol})`, flags: toTokenRisk.flags, level: toTokenRisk.level as 'danger' | 'warning' });
                }
                if (addrRisk && addrRisk.level !== 'safe' && addrRisk.level !== 'unknown' && addrRisk.flags.length > 0) {
                  risks.push({ label: 'Destination wallet risk', flags: addrRisk.flags, level: addrRisk.level as 'danger' | 'warning' });
                }
                if (risks.length === 0) return null;
                const topLevel = risks.some(r => r.level === 'danger') ? 'danger' : 'warning';
                return (
                  <div style={{ background: riskBg(topLevel), border: `1px solid ${riskColor(topLevel)}44`, borderRadius: '1rem', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span className="russo-one-regular" style={{ fontSize: 10, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.1em', color: riskColor(topLevel), display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {topLevel === 'danger' ? <AlertTriangle size={12} /> : <Zap size={12} />}
                        {topLevel === 'danger' ? 'Security Risk Detected' : 'Caution'}
                      </span>
                      <button type="button" onClick={() => setRiskDismissed(true)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#8a8f98', fontSize: 12, padding: '0 2px', lineHeight: 1 }}>✕</button>
                    </div>
                    {risks.map((r, ri) => (
                      <div key={ri}>
                        <p className="russo-one-regular" style={{ fontSize: 9, color: '#8a8f98', fontWeight: 400, textTransform: 'uppercase', margin: '0 0 2px' }}>{r.label}</p>
                        {r.flags.map((f, fi) => (
                          <p key={fi} style={{ fontSize: 11, color: riskColor(r.level), margin: '1px 0', fontWeight: 600 }}>• {f}</p>
                        ))}
                      </div>
                    ))}
                    <p style={{ fontSize: 9, color: '#8a8f98', margin: '4px 0 0', fontStyle: 'italic' }}>
                      Powered by GoPlus Security · dismiss to proceed anyway
                    </p>
                  </div>
                );
              })()}

              {(() => {
                const hasBlockingRisk = !riskDismissed && (
                  (fromTokenRisk?.level === 'danger' && fromTokenRisk.flags.length > 0) ||
                  (toTokenRisk?.level === 'danger' && toTokenRisk.flags.length > 0) ||
                  (addrRisk?.level === 'danger' && addrRisk.flags.length > 0)
                );
                const disabled = !fromToken || !toToken || !amount || hasBlockingRisk || isSameChainSameToken || hasInvalidToAddress;
                return (
                  <Button
                    fullWidth
                    radius="lg"
                    color={hasBlockingRisk ? 'danger' : 'primary'}
                    variant={hasBlockingRisk ? 'flat' : 'solid'}
                    isDisabled={disabled}
                    onPress={getQuote}
                    className={`h-14 russo-one-regular tracking-wider ${hasBlockingRisk ? 'text-[11px]' : 'text-[14px]'}`}
                  >
                    {upperEn(hasBlockingRisk ? 'Dismiss Risk Warning First' : 'Get Quote')}
                  </Button>
                );
              })()}
            </div>
          )}

          {/* ── Confirm screen ── */}
          {status === 'confirm' && quote && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ ...box, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 11, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.02em', margin: 0 }}>
                  {isBridgeAction ? 'Sweep / Bridge Preview' : 'Swap Preview'}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 3px' }}>You pay</p>
                    <p style={{ color: '#23262b', fontWeight: 900, fontSize: 18, margin: 0 }}>{amount} {fromToken?.symbol}</p>
                    <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, margin: '2px 0 0' }}>{fromChain.name}</p>
                  </div>
                  <ArrowDownUp size={18} style={{ color: '#2b2d33', flexShrink: 0 }} />
                  <div style={{ flex: 1, textAlign: 'right' }}>
                    <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 3px' }}>You receive ~</p>
                    <p style={{ color: '#2b2d33', fontWeight: 900, fontSize: 18, margin: 0 }}>{toAmountDisplay} {toToken?.symbol}</p>
                    <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, margin: '2px 0 0' }}>{toChain.name}</p>
                  </div>
                </div>

                {isExternalRecipient && (
                  <div style={{ borderTop: '1px solid rgba(166,177,198,0.12)', paddingTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                      <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 8.5, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>
                        Destination Wallet
                      </p>
                      <p style={{ color: '#1e293b', fontSize: 11, fontWeight: 700, margin: '2px 0 0', fontFamily: "var(--font-sf-mono), 'SF Mono', monospace" }}>
                        {matchedContact ? `${matchedContact.name} · ` : ''}{shortAddr(effectiveRecipient)}
                      </p>
                    </div>
                    <span className="sf-bold" style={{ fontSize: 8.5, fontWeight: 700, color: '#2b2d33', background: 'rgba(43,45,51,0.08)', border: '1px solid rgba(43,45,51,0.2)', borderRadius: 6, padding: '2px 6px', textTransform: 'uppercase' }}>
                      External Wallet
                    </span>
                  </div>
                )}

                <div style={{ borderTop: '1px solid rgba(166,177,198,0.12)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    {gasCostUSD && <span className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400 }}>Gas ~${gasCostUSD}</span>}
                    <span className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400 }}>~{Math.ceil(durationSec / 60)} min</span>
                    <span className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400 }}>0.5% slippage</span>
                  </div>
                  <p className="sf-bold" style={{ color: '#23262b', fontSize: 9.5, fontWeight: 700, margin: 0, textAlign: 'center' }}>
                    {isZkSync
                      ? 'ABD Routing Fee: 0% (zkSync) · Standard same-chain Send is 0%'
                      : 'ABD Routing Fee: 0.40% · Standard same-chain Send is 0%'}
                  </p>
                </div>
              </div>

              {fromToken && fromToken.address !== ZERO_ADDR && quote.estimate.approvalAddress && (
                <p className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, background: 'rgba(43,45,51,0.06)', border: '1px solid rgba(43,45,51,0.15)', borderRadius: 10, padding: '8px 12px', margin: 0 }}>
                  Token approval will be sent first (~12s wait), then the {isBridgeAction ? 'bridge' : 'swap'}.
                </p>
              )}
              {activeLedger && (
                <p style={{ color: '#8a8f98', fontSize: 11, background: 'rgba(138,143,152,0.08)', border: '1px solid rgba(138,143,152,0.2)', borderRadius: 10, padding: '8px 12px', margin: 0 }}>
                  <strong>Ledger:</strong> Your device will show contract call data. Enable &ldquo;Blind signing&rdquo; in the Ethereum app settings if prompted.
                </p>
              )}

              {errMsg && <p style={{ color: '#b91c1c', fontSize: 12, margin: 0 }}>{errMsg}</p>}

              <div style={{ display: 'flex', gap: 10 }}>
                <Button variant="bordered" radius="lg" onPress={() => { setStatus('idle'); setQuote(null); setErrMsg(''); }}
                  className="h-12 flex-1 russo-one-regular text-[#8a8f98]">
                  {upperEn('Back')}
                </Button>
                <Button color="primary" radius="lg" onPress={executeSwap}
                  className="h-12 flex-[2] russo-one-regular tracking-wider text-[13px]">
                  {upperEn(isBridgeAction ? 'Confirm Sweep / Bridge' : 'Confirm Swap')}
                </Button>
              </div>
            </div>
          )}

          {/* Error with retry */}
          {status === 'error' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '16px 0' }}>
              <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(185,28,28,0.1)', border: '2px solid rgba(185,28,28,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={22} style={{ color: '#b91c1c' }} />
              </div>
              <span style={{ color: '#b91c1c', fontSize: 13, fontWeight: 700, textAlign: 'center' }}>{errMsg}</span>
              <Button variant="bordered" radius="lg" onPress={() => { setStatus('idle'); setErrMsg(''); setQuote(null); }}
                className="px-7 russo-one-regular text-[#8a8f98]">
                {upperEn('Try Again')}
              </Button>
            </div>
          )}

        </div>

        {/* Footer */}
        <div style={{ padding: '12px 24px', borderTop: '1px solid rgba(166,177,198,0.05)', flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <p
              className="sf-bold"
              style={{
                margin: 0,
                fontSize: 8.5,
                fontWeight: 700,
                color: '#5b616b',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                textAlign: 'center',
                lineHeight: 1.45,
              }}
            >
              0.40% swap/bridge routing fee · 0% on standard sends · network gas goes to the chain
            </p>
            <span className="russo-one-regular" style={{ color: '#8a8f98', fontSize: 9, fontWeight: 400, letterSpacing: '0.04em' }}>Powered by LiFi · Best-route aggregation across 30+ chains</span>
          </div>
        </div>
      </div>
    </div>
  );
}
