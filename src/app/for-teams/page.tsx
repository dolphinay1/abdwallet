import type { Metadata } from 'next';
import Link from 'next/link';
import { Bot, Shield, Layers, Users, ArrowRight } from 'lucide-react';
import { ToolPageShell } from '@/components/tools/ToolPageShell';

export const metadata: Metadata = {
  title: 'White-Label Burner Wallet, AI Agent Vaults & Partner Rev-Share',
  description:
    'Deploy disposable multi-chain wallets, anti-drainer token & approval scanners, or AI agent session vaults under your brand — plus 30% partner revenue share.',
  alternates: { canonical: '/for-teams' },
};

const PACKAGES = [
  {
    icon: <Bot className="w-5 h-5" />,
    tag: 'AI Agents & Trading Bots',
    title: 'Ephemeral Multi-Chain Vault',
    price: '$149 / mo benchmark tier',
    points: [
      '13+ chains (EVM, Solana, Bitcoin, TRON, Sui, Aptos, XRP)',
      'Cloudflare edge sub-50ms RPC & Multicall3 approval checks',
      'Pre-sign dry-run simulation & GoPlus/Honeypot risk guard',
    ],
  },
  {
    icon: <Layers className="w-5 h-5" />,
    tag: 'Airdrop Platforms, Games & DeFi',
    title: 'White-Label Burner Deployment',
    price: '$299 / mo or custom deployment',
    points: [
      'Zero-install guest onboarding under your own custom domain',
      'PBKDF2 600k + AES-256-GCM persistent or auto-shred sessions',
      'Custom LI.FI swap routing & staking referral treasury split',
    ],
  },
  {
    icon: <Users className="w-5 h-5" />,
    tag: 'Alpha Groups & Security Creators',
    title: 'Zero-Cost Affiliate Partner Program',
    price: '30% Swap / Route Revenue Share',
    points: [
      'Zero upfront budget — share custom security/burner links',
      'Built-in Token Scanner + Approval Checker utility for members',
      'Protect community followers from mint drainers & blind signing',
    ],
  },
];

export default function ForTeamsPage() {
  return (
    <ToolPageShell
      activePath="/for-teams"
      eyebrow="B2B Infrastructure & Partner Distribution"
      title="Disposable Wallet Stack & Affiliate Partnerships"
      subtitle="Run isolated multi-chain burner wallets, transaction simulation, and honeypot scanners inside your Web3 product, AI agent workflow, or alpha community."
    >
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PACKAGES.map((pkg) => (
          <div key={pkg.title} className="neu-card-sm p-6 border border-white/60 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="w-9 h-9 rounded-full neu-pill-inset flex items-center justify-center text-slate-800">
                {pkg.icon}
              </div>
              <p className="text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">
                {pkg.tag}
              </p>
              <h2 className="text-base font-black text-slate-900">{pkg.title}</h2>
              <p className="text-xs font-bold text-slate-800">{pkg.price}</p>
              <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                {pkg.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </section>

      <section className="neu-card p-6 sm:p-8 border border-white/60 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-700">
            <Shield className="w-3.5 h-3.5" />
            Ready to Deploy on Cloudflare Workers
          </div>
          <h2 className="text-lg font-black text-slate-900">Need custom integration or affiliate onboarding?</h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
            Reach out via <code className="font-mono font-bold text-slate-900">partners@abdwallet.com</code> or review the live security architecture & open-source repository first.
          </p>
        </div>
        <Link
          href="/security"
          className="px-6 py-3 rounded-full bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 shrink-0 hover:opacity-90"
        >
          Inspect Security Proof
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>
    </ToolPageShell>
  );
}
