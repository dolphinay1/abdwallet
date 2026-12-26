'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import * as bip39 from 'bip39';
import { Copy, Check, Download, RotateCw, ArrowRight } from 'lucide-react';

export function SeedGeneratorTool() {
  const [wordCount, setWordCount] = useState<12 | 24>(12);
  const [words, setWords] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const regenerate = useCallback((count: 12 | 24) => {
    const bits = count === 24 ? 256 : 128;
    const phrase = bip39.generateMnemonic(bits);
    setWords(phrase.split(' '));
    setCopied(false);
  }, []);

  useEffect(() => {
    regenerate(wordCount);
  }, [wordCount, regenerate]);

  const mnemonic = words.join(' ');

  const handleCopy = async () => {
    if (!mnemonic) return;
    await navigator.clipboard.writeText(mnemonic).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!mnemonic) return;
    const content = [
      '=====================================================',
      'ABD WALLET - BIP-39 SECRET RECOVERY PHRASE',
      '=====================================================',
      `Generated: ${new Date().toISOString()}`,
      `Entropy: ${wordCount === 24 ? '256-bit (24 words)' : '128-bit (12 words)'} via browser Web Crypto`,
      '',
      ...words.map((w, i) => `${String(i + 1).padStart(2, ' ')}. ${w}`),
      '',
      `SINGLE-LINE: ${mnemonic}`,
      '=====================================================',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `abd-wallet-${wordCount}-words-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="neu-card p-6 sm:p-8 border border-white/60 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {([12, 24] as const).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => setWordCount(cnt)}
              className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider cursor-pointer transition-all ${
                wordCount === cnt ? 'bg-[#181B22] text-white' : 'neu-pill-inset text-slate-700 hover:text-slate-950'
              }`}
            >
              {cnt} Words ({cnt === 24 ? '256-bit' : '128-bit'})
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => regenerate(wordCount)}
          className="neu-pill-inset px-4 py-2 text-xs font-black uppercase tracking-wider text-slate-800 hover:text-slate-950 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
          Generate Fresh Entropy
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {words.length === 0
          ? Array.from({ length: wordCount }).map((_, idx) => (
              <div key={idx} className="neu-inset px-3 py-2.5 h-10 animate-pulse" />
            ))
          : words.map((word, idx) => (
              <div
                key={`${idx}-${word}`}
                className="neu-inset px-3.5 py-2.5 flex items-center gap-2 text-xs font-mono"
              >
                <span className="text-slate-400 font-bold select-none w-5">{idx + 1}.</span>
                <span className="font-black text-slate-900 select-all">{word}</span>
              </div>
            ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="neu-card-sm px-4 py-2.5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer text-slate-800 hover:text-slate-950"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied Phrase' : 'Copy Single-Line'}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="neu-card-sm px-4 py-2.5 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer text-slate-800 hover:text-slate-950"
          >
            <Download className="w-3.5 h-3.5" />
            Download .txt
          </button>
        </div>

        <Link
          href="/"
          className="px-5 py-2.5 rounded-2xl bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 hover:opacity-90"
        >
          Import into ABD Burner
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
