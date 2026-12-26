import type { Metadata } from 'next';
import { ToolPageShell } from '@/components/tools/ToolPageShell';
import { SeedGeneratorTool } from '@/components/tools/SeedGeneratorTool';

export const metadata: Metadata = {
  title: 'Offline-Ready BIP-39 12 & 24 Word Seed Phrase Generator',
  description:
    'Generate 128-bit (12-word) or 256-bit (24-word) BIP-39 mnemonic recovery phrases entirely inside browser Web Crypto memory with zero server calls.',
  alternates: { canonical: '/seed-generator' },
};

export default function SeedGeneratorPage() {
  return (
    <ToolPageShell
      activePath="/seed-generator"
      eyebrow="Client-Side BIP-39 Entropy"
      title="12 & 24 Word Seed Phrase Generator"
      subtitle="Generated 100% locally in your browser using cryptographically secure Web Crypto entropy. Disconnect from the internet before downloading if generating a cold-storage phrase."
    >
      <SeedGeneratorTool />

      <section className="neu-card-sm p-6 border border-white/60 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <h2 className="font-black text-slate-900 mb-1">100% Client-Side</h2>
          <p className="text-slate-600 leading-relaxed">
            Mnemonic derivation uses standard <code className="font-mono">bip39</code> + browser <code className="font-mono">crypto.getRandomValues</code>. Zero phrases ever leave your device.
          </p>
        </div>
        <div>
          <h2 className="font-black text-slate-900 mb-1">Universal Derivation</h2>
          <p className="text-slate-600 leading-relaxed">
            Compatible with ABD Wallet, MetaMask, Ledger, Trezor, Phantom, and standard BIP-44/BIP-84 wallets.
          </p>
        </div>
        <div>
          <h2 className="font-black text-slate-900 mb-1">Burner vs Cold Use</h2>
          <p className="text-slate-600 leading-relaxed">
            Ideal for spawning disposable burner wallets in seconds. For long-term cold holdings, generate offline on a clean device and verify paper backups.
          </p>
        </div>
      </section>
    </ToolPageShell>
  );
}
