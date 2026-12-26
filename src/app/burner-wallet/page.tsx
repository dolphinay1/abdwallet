import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Flame, Lock, Shield, Cpu } from 'lucide-react';
import { ToolPageShell } from '@/components/tools/ToolPageShell';

export const metadata: Metadata = {
  title: 'Anonymous Burner & Disposable Multi-Chain Crypto Wallet',
  description:
    'Spawn a zero-signup disposable burner wallet across EVM, Bitcoin, Solana, TRON, and Sui in browser RAM. Isolate risky airdrops, mints, and dApps from your primary wallet.',
  alternates: { canonical: '/burner-wallet' },
};

const USE_CASES = [
  {
    icon: <Flame className="w-5 h-5" />,
    title: 'Quarantine Risky Mints & Airdrops',
    body: 'Never connect your Ledger or primary portfolio wallet to an unverified mint or airdrop claim. Fund a disposable ABD Wallet address with only exact gas.',
  },
  {
    icon: <Lock className="w-5 h-5" />,
    title: 'RAM-Only Vault & Instant Shred',
    body: 'Private keys are generated with ethers.js & Web Crypto inside your browser, encrypted with AES-256-GCM + PBKDF2, and wiped when you shred the session.',
  },
  {
    icon: <Shield className="w-5 h-5" />,
    title: 'Built-In Pre-Sign Guardrails',
    body: 'Dry-run transactions via eth_call simulation, check GoPlus honeypot & phishing flags before sending, and audit ERC-20 token allowances.',
  },
  {
    icon: <Cpu className="w-5 h-5" />,
    title: '13+ Ecosystems Without Installs',
    body: 'Derive client-side keys for 20+ EVM chains alongside Bitcoin, Solana, TRON (TRC-20 USDT), Sui, Aptos, XRP, Stellar, Nano, Hedera, Litecoin, Dogecoin, and Bitcoin Cash.',
  },
];

export default function BurnerWalletPage() {
  return (
    <ToolPageShell
      activePath="/burner-wallet"
      eyebrow="ABD = Anonymous · Burner · Disposable"
      title="Disposable Crypto Burner Wallet in Browser RAM"
      subtitle="Zero signup, zero KYC, zero tracking. Generate an isolated multi-chain wallet in one click, fund only what you are willing to risk, and shred keys when finished."
    >
      <div className="neu-card p-6 sm:p-8 border border-white/60 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center sm:text-left">
          <h2 className="text-lg font-black text-slate-900">Ready in under 2 seconds</h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
            Your recovery phrase is generated purely on your device and never transmitted to any server.
            Prefer an extension popup for Uniswap/dApps? Pair the web vault with the Manifest V3 Chrome extension.
          </p>
        </div>
        <Link
          href="/"
          className="px-6 py-3.5 rounded-full bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 shrink-0 hover:opacity-90"
        >
          Spawn Burner Wallet
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {USE_CASES.map((item) => (
          <div key={item.title} className="neu-card-sm p-6 border border-white/60 space-y-2.5">
            <div className="w-9 h-9 rounded-full neu-pill-inset flex items-center justify-center text-slate-800">
              {item.icon}
            </div>
            <h2 className="text-sm font-black text-slate-900">{item.title}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{item.body}</p>
          </div>
        ))}
      </section>

      <section className="neu-card-sm p-6 border border-white/60 space-y-4">
        <h2 className="text-base font-black text-slate-900">Free Companion Security Tools</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <Link href="/token-scanner" className="neu-inset p-4 hover:bg-white/50 transition-colors">
            <div className="font-black text-slate-900 mb-1">Token & Address Scanner →</div>
            <p className="text-slate-600">Check buy/sell taxes, honeypots, and phishing links before touching a contract.</p>
          </Link>
          <Link href="/approval-checker" className="neu-inset p-4 hover:bg-white/50 transition-colors">
            <div className="font-black text-slate-900 mb-1">ERC-20 Approval Checker →</div>
            <p className="text-slate-600">Find unlimited allowances granted to DEX routers & bridges in ~1 second.</p>
          </Link>
          <Link href="/seed-generator" className="neu-inset p-4 hover:bg-white/50 transition-colors">
            <div className="font-black text-slate-900 mb-1">BIP-39 Seed Generator →</div>
            <p className="text-slate-600">Create 12 or 24 recovery words locally via Web Crypto CSPRNG.</p>
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
          <Link href="/vs-metamask" className="neu-inset p-4 hover:bg-white/50 transition-colors">
            <div className="font-black text-slate-900 mb-1">ABD Wallet vs MetaMask &amp; Rabby →</div>
            <p className="text-slate-600">Side-by-side comparison of blast radius, swap fees, and when to use a burner.</p>
          </Link>
          <Link href="/anti-drainer-guide" className="neu-inset p-4 hover:bg-white/50 transition-colors">
            <div className="font-black text-slate-900 mb-1">Anti-Drainer Security Guide →</div>
            <p className="text-slate-600">4-step playbook against AI phishing lures and stale unlimited approvals.</p>
          </Link>
        </div>
      </section>
    </ToolPageShell>
  );
}
