'use client';

import React, { useState } from 'react';
import { X, Check, AlertCircle, Trash2 } from 'lucide-react';
import { CustomChain, saveCustomChain, loadCustomChains, deleteCustomChain } from '@/lib/custom-chains';

interface Props {
  onClose: () => void;
  onSaved: (chain?: CustomChain) => void;
}

export function CustomChainModal({ onClose, onSaved }: Props) {
  const [chainId, setChainId] = useState('');
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [rpcUrl, setRpcUrl] = useState('');
  const [explorerUrl, setExplorerUrl] = useState('');
  const [color, setColor] = useState('#0f766e');
  const [status, setStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [errMsg, setErrMsg] = useState('');
  const [savedChains, setSavedChains] = useState<CustomChain[]>(() => loadCustomChains());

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

  const handleTest = async () => {
    const trimmed = rpcUrl.trim();
    if (!trimmed) { setErrMsg('Enter RPC URL first'); return; }
    if (!trimmed.startsWith('https://')) { setErrMsg('HTTPS RPC URL is required'); return; }
    setStatus('testing'); setErrMsg('');
    try {
      const res = await fetch('/api/custom-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'rpc', rpcUrl: trimmed, method: 'eth_chainId', params: [] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.error || typeof data?.result !== 'string') {
        const msg = typeof data?.error === 'string' ? data.error : data?.error?.message || `HTTP ${res.status}`;
        throw new Error(msg);
      }
      const returnedId = parseInt(data.result, 16);
      if (!returnedId || isNaN(returnedId)) throw new Error('Invalid chainId returned by RPC');
      const id = parseInt(chainId);
      if (id && returnedId !== id) {
        setErrMsg(`RPC returned chain ID ${returnedId}, expected ${id}`);
        setStatus('error'); return;
      }
      if (!chainId) setChainId(String(returnedId));
      setStatus('ok');
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message.slice(0, 120) : 'RPC connection failed');
      setStatus('error');
    }
  };

  const handleSave = () => {
    const id = parseInt(chainId);
    const trimmedRpc = rpcUrl.trim();
    if (!id || !name.trim() || !symbol.trim() || !trimmedRpc) { setErrMsg('Fill all required fields'); return; }
    if (!trimmedRpc.startsWith('https://')) { setErrMsg('HTTPS RPC URL is required'); return; }
    const chain: CustomChain = {
      id, name: name.trim(), shortName: (shortName || symbol).trim().toUpperCase().slice(0, 6),
      symbol: symbol.trim(), rpcUrl: trimmedRpc, explorerUrl: explorerUrl.trim(), color, decimals: 18,
    };
    saveCustomChain(chain);
    setSavedChains(loadCustomChains());
    onSaved(chain);
    onClose();
  };

  const handleDelete = (id: number) => {
    deleteCustomChain(id);
    setSavedChains(loadCustomChains());
    onSaved();
  };

  return (
    <div onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(228,230,238,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: '#e4e6ee', boxShadow: '9px 9px 18px rgba(166,177,198,0.55), -9px -9px 18px rgba(255,255,255,0.9)', borderRadius: '1.5rem', width: 420, maxWidth: '95vw', maxHeight: '90vh', overflowY: 'auto', padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <span className="sf-display-black" style={{ color: '#1e293b', fontSize: 18, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.02em' }}>Add Custom Chain</span>
          <button
            aria-label="Close custom chain modal"
            onClick={onClose}
            style={{ background: '#e4e6ee', boxShadow: '3px 3px 6px rgba(166,177,198,0.55), -3px -3px 6px rgba(255,255,255,0.9)', border: 'none', borderRadius: '0.6rem', padding: 7, cursor: 'pointer', color: '#8a8f98', display: 'flex' }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <span style={lbl}>Chain ID *</span>
              <div style={box}><input style={inp} placeholder="e.g. 2020" value={chainId} onChange={e => setChainId(e.target.value.replace(/\D/g, ''))} /></div>
            </div>
            <div>
              <span style={lbl}>Symbol *</span>
              <div style={box}><input style={inp} placeholder="e.g. RON" value={symbol} onChange={e => setSymbol(e.target.value)} /></div>
            </div>
          </div>

          <div>
            <span style={lbl}>Network Name *</span>
            <div style={box}><input style={inp} placeholder="e.g. Ronin" value={name} onChange={e => setName(e.target.value)} /></div>
          </div>

          <div>
            <span style={lbl}>Short Name</span>
            <div style={box}><input style={inp} placeholder="e.g. RON (auto-filled from symbol)" value={shortName} onChange={e => setShortName(e.target.value)} /></div>
          </div>

          <div>
            <span style={lbl}>RPC URL *</span>
            <div style={{ ...box, display: 'flex', alignItems: 'center', gap: 8 }}>
              <input style={{ ...inp, flex: 1 }} placeholder="https://..." value={rpcUrl} onChange={e => { setRpcUrl(e.target.value); setStatus('idle'); }} />
              <button className="russo-one-regular" onClick={handleTest} style={{ flexShrink: 0, background: 'rgba(43,45,51,0.1)', border: '1px solid rgba(43,45,51,0.25)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', color: '#2b2d33', fontSize: 10, fontWeight: 400, textTransform: 'uppercase' }}>
                {status === 'testing' ? '...' : 'Test'}
              </button>
              {status === 'ok' && <Check size={14} style={{ color: '#2b2d33', flexShrink: 0 }} />}
              {status === 'error' && <AlertCircle size={14} style={{ color: '#b91c1c', flexShrink: 0 }} />}
            </div>
          </div>

          <div>
            <span style={lbl}>Explorer URL</span>
            <div style={box}><input style={inp} placeholder="https://..." value={explorerUrl} onChange={e => setExplorerUrl(e.target.value)} /></div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ ...lbl, marginBottom: 0 }}>Color</span>
            <input type="color" value={color} onChange={e => setColor(e.target.value)}
              style={{ width: 36, height: 28, border: 'none', borderRadius: 6, cursor: 'pointer', background: 'transparent', padding: 0 }} />
            <span style={{ color: '#8a8f98', fontSize: 11 }}>{color}</span>
          </div>

          {errMsg && (
            <div style={{ background: 'rgba(255,100,100,0.1)', border: '1px solid rgba(255,100,100,0.2)', borderRadius: 8, padding: '8px 12px', color: '#b91c1c', fontSize: 11 }}>
              {errMsg}
            </div>
          )}

          <button className="russo-one-regular" onClick={handleSave}
            style={{ background: '#2b2d33', color: '#f5f6fa', border: 'none', borderRadius: '0.75rem', padding: '14px', fontSize: 13, fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.05em', cursor: 'pointer', marginTop: 4 }}>
            Save Chain
          </button>

          {savedChains.length > 0 && (
            <div style={{ marginTop: 8, paddingTop: 12, borderTop: '1px solid rgba(166,177,198,0.2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={lbl}>Saved Custom Chains ({savedChains.length})</span>
              {savedChains.map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 10, background: 'rgba(166,177,198,0.08)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: '#23262b', fontSize: 12, fontWeight: 700 }}>{c.name} ({c.symbol})</div>
                    <div style={{ color: '#64748b', fontSize: 10 }}>ID {c.id} · {c.rpcUrl}</div>
                  </div>
                  <button
                    aria-label={`Delete ${c.name}`}
                    onClick={() => handleDelete(c.id)}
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
