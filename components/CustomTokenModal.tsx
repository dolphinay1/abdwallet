'use client';

import React, { useState } from 'react';
import { X, Check, AlertCircle, Trash2 } from 'lucide-react';
import { ethers } from 'ethers';
import { CHAINS } from '@/lib/chains';
import { getProvider } from '@/lib/provider';
import { CustomChain } from '@/lib/custom-chains';
import { CustomToken, saveCustomToken, loadCustomTokens, deleteCustomToken } from '@/lib/custom-tokens';

const ERC20_META_ABI = [
  'function symbol() view returns (string)',
  'function name() view returns (string)',
  'function decimals() view returns (uint8)',
];

interface Props {
  customChains: CustomChain[];
  activeAddress: string | null;
  onClose: () => void;
  onSaved: (token?: CustomToken) => void;
}

export function CustomTokenModal({ customChains, activeAddress, onClose, onSaved }: Props) {
  const allChains = [
    ...CHAINS.filter(c => !c.isTestnet).map(c => ({ id: c.id, name: c.name, rpcUrl: '', symbol: c.symbol, isBuiltin: true })),
    ...customChains.map(c => ({ id: c.id, name: c.name, rpcUrl: c.rpcUrl, symbol: c.symbol, isBuiltin: false })),
  ];

  const [selectedChainId, setSelectedChainId] = useState(1);
  const [contractAddress, setContractAddress] = useState('');
  const [tokenSymbol, setTokenSymbol] = useState('');
  const [tokenName, setTokenName] = useState('');
  const [decimals, setDecimals] = useState('18');
  const [fetchStatus, setFetchStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [errMsg, setErrMsg] = useState('');
  const [savedTokens, setSavedTokens] = useState<CustomToken[]>(() => loadCustomTokens());

  const box: React.CSSProperties = {
    background: '#e4e6ee', boxShadow: 'inset 3px 3px 6px rgba(166,177,198,0.5), inset -3px -3px 6px rgba(255,255,255,0.9)', borderRadius: '0.75rem',
    padding: '10px 14px', border: '1px solid rgba(166,177,198,0.08)',
  };
  const inp: React.CSSProperties = {
    width: '100%', background: 'transparent', border: 'none', outline: 'none',
    color: '#23262b', fontSize: 13, fontFamily: 'inherit',
  };
  const lbl: React.CSSProperties = {
    color: '#8a8f98', fontSize: 10, fontWeight: 400, textTransform: 'uppercase',
    letterSpacing: '0.1em', marginBottom: 4, display: 'block', fontFamily: "var(--font-sf-rounded), 'SF Pro Rounded', sans-serif",
  };

  const handleFetch = async () => {
    const addr = contractAddress.trim();
    if (!ethers.isAddress(addr)) { setErrMsg('Enter a valid contract address (0x...)'); return; }
    const chain = allChains.find(c => c.id === selectedChainId);
    if (!chain) return;
    setFetchStatus('loading'); setErrMsg('');
    try {
      const provider = getProvider(selectedChainId, chain.isBuiltin ? undefined : chain.rpcUrl);
      const contract = new ethers.Contract(addr, ERC20_META_ABI, provider);
      const [sym, nm, dec] = await Promise.all([
        contract.symbol(),
        contract.name(),
        contract.decimals(),
      ]);
      setTokenSymbol(String(sym));
      setTokenName(String(nm));
      setDecimals(String(Number(dec)));
      setFetchStatus('ok');
    } catch {
      setErrMsg('Could not read token info. Enter manually.');
      setFetchStatus('error');
    }
  };

  const handleSave = () => {
    const addr = contractAddress.trim();
    if (!ethers.isAddress(addr) || !tokenSymbol.trim() || !tokenName.trim()) {
      setErrMsg('Fill all required fields with a valid contract address');
      return;
    }
    const token: CustomToken = {
      chainId: selectedChainId,
      contractAddress: addr,
      symbol: tokenSymbol.trim(),
      name: tokenName.trim(),
      decimals: parseInt(decimals) || 18,
    };
    saveCustomToken(token);
    setSavedTokens(loadCustomTokens());
    onSaved(token);
    onClose();
  };

  const handleDelete = (chainId: number, addr: string) => {
    deleteCustomToken(chainId, addr);
    setSavedTokens(loadCustomTokens());
    onSaved();
  };

  return (
    <div onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(228,230,238,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: '#e4e6ee', boxShadow: '9px 9px 18px rgba(166,177,198,0.55), -9px -9px 18px rgba(255,255,255,0.9)', borderRadius: '1.5rem', width: 420, maxWidth: '95vw', maxHeight: '90vh', overflowY: 'auto', padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <span className="sf-display-black" style={{ color: '#1e293b', fontSize: 18, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.02em' }}>Add Custom Token</span>
          <button
            aria-label="Close custom token modal"
            onClick={onClose}
            style={{ background: '#e4e6ee', boxShadow: '3px 3px 6px rgba(166,177,198,0.55), -3px -3px 6px rgba(255,255,255,0.9)', border: 'none', borderRadius: '0.6rem', padding: 7, cursor: 'pointer', color: '#8a8f98', display: 'flex' }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <span style={lbl}>Network</span>
            <div style={{ ...box, padding: '6px 10px' }}>
              <select value={selectedChainId} onChange={e => setSelectedChainId(parseInt(e.target.value))}
                style={{ ...inp, cursor: 'pointer' }}>
                {allChains.map(c => <option key={c.id} value={c.id}>{c.name} ({c.symbol})</option>)}
              </select>
            </div>
          </div>

          <div>
            <span style={lbl}>Contract Address *</span>
            <div style={{ ...box, display: 'flex', alignItems: 'center', gap: 8 }}>
              <input style={{ ...inp, flex: 1 }} placeholder="0x..." value={contractAddress}
                onChange={e => { setContractAddress(e.target.value); setFetchStatus('idle'); }} />
              <button className="russo-one-regular" onClick={handleFetch} style={{ flexShrink: 0, background: 'rgba(43,45,51,0.1)', border: '1px solid rgba(43,45,51,0.25)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', color: '#2b2d33', fontSize: 10, fontWeight: 400, textTransform: 'uppercase' }}>
                {fetchStatus === 'loading' ? '...' : 'Auto-fill'}
              </button>
              {fetchStatus === 'ok' && <Check size={14} style={{ color: '#2b2d33', flexShrink: 0 }} />}
              {fetchStatus === 'error' && <AlertCircle size={14} style={{ color: '#b91c1c', flexShrink: 0 }} />}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <span style={lbl}>Symbol *</span>
              <div style={box}><input style={inp} placeholder="e.g. USDC" value={tokenSymbol} onChange={e => setTokenSymbol(e.target.value)} /></div>
            </div>
            <div>
              <span style={lbl}>Decimals</span>
              <div style={box}><input style={inp} type="number" value={decimals} onChange={e => setDecimals(e.target.value)} /></div>
            </div>
          </div>

          <div>
            <span style={lbl}>Token Name *</span>
            <div style={box}><input style={inp} placeholder="e.g. USD Coin" value={tokenName} onChange={e => setTokenName(e.target.value)} /></div>
          </div>

          {errMsg && (
            <div style={{ background: 'rgba(255,100,100,0.1)', border: '1px solid rgba(255,100,100,0.2)', borderRadius: 8, padding: '8px 12px', color: '#b91c1c', fontSize: 11 }}>
              {errMsg}
            </div>
          )}

          <button className="russo-one-regular" onClick={handleSave}
            style={{ background: '#2b2d33', color: '#f5f6fa', border: 'none', borderRadius: '0.75rem', padding: '14px', fontSize: 13, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.05em', cursor: 'pointer', marginTop: 4 }}>
            Save Token
          </button>

          {savedTokens.length > 0 && (
            <div style={{ marginTop: 8, paddingTop: 12, borderTop: '1px solid rgba(166,177,198,0.2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={lbl}>Saved Custom Tokens ({savedTokens.length})</span>
              {savedTokens.map(t => (
                <div key={`${t.chainId}-${t.contractAddress}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 10, background: 'rgba(166,177,198,0.08)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: '#23262b', fontSize: 12, fontWeight: 700 }}>{t.symbol} · {t.name}</div>
                    <div style={{ color: '#64748b', fontSize: 10 }}>Chain {t.chainId} · {t.contractAddress.slice(0, 10)}…{t.contractAddress.slice(-6)}</div>
                  </div>
                  <button
                    aria-label={`Delete ${t.symbol}`}
                    onClick={() => handleDelete(t.chainId, t.contractAddress)}
                    style={{ background: 'rgba(185,28,28,0.08)', border: '1px solid rgba(185,28,28,0.2)', borderRadius: 8, padding: 6, cursor: 'pointer', color: '#b91c1c', display: 'flex', flexShrink: 0 }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
