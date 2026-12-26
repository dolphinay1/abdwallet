import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Flame, Search, ShieldAlert, Repeat } from 'lucide-react';
import { ToolPageShell } from '@/components/tools/ToolPageShell';

export const metadata: Metadata = {
  title: 'How to Protect Against AI Crypto Drainers & Malicious Approvals',
  description:
    'A practical 4-step wallet isolation guide against AI-crafted phishing frontends, dormant ERC-20 router exploits, and blind signing drainers.',
  alternates: { canonical: '/anti-drainer-guide' },
};

const STEPS = [
  {
    step: '01',
    icon: <Flame className="w-5 h-5" />,
    title: 'Assume visual URL checks will eventually fail',
    body: 'Attackers now use LLMs to generate pixel-perfect phishing clones, convincing support threads, and timed airdrop lures. The only defense that scales is keeping blast radius at $0: never connect your primary vault to an unfamiliar dApp, mint, or claim link.',
    ctaHref: '/',
    ctaLabel: 'Spawn an isolated burner wallet →',
  },
  {
    step: '02',
    icon: <Search className="w-5 h-5" />,
    title: 'Scan contracts, addresses, and domains before signing',
    body: 'Before funding a session or approving a swap, run the token contract, recipient address, and dApp URL through automated risk checks for honeypots, hidden sell taxes, mintable supply traps, and flagged phishing domains.',
    ctaHref: '/token-scanner',
    ctaLabel: 'Open free Token & dApp Scanner →',
  },
  {
    step: '03',
    icon: <ShieldAlert className="w-5 h-5" />,
    title: 'Simulate transactions and kill stale unlimited approvals',
    body: 'Dormant router approvals from years ago still drain wallets across multiple chains when old contracts are exploited. Always preview balance changes via eth_call simulation before signing and revoke unused allowances regularly.',
    ctaHref: '/approval-checker',
    ctaLabel: 'Audit allowances with Approval Checker →',
  },
  {
    step: '04',
    icon: <Repeat className="w-5 h-5" />,
    title: 'Sweep funds back and burn the session wallet',
    body: 'Never leave idle funds or active approvals sitting on a hot interaction wallet. Once your mint, swap, or claim is done, send funds back to your cold vault (0% fee on standard same-chain sends, or optional 0.40% cross-chain Sweep and Burn via LI.FI) and close/shred the burner.',
    ctaHref: '/vs-metamask',
    ctaLabel: 'Compare burner vs daily wallets →',
  },
];

export default function AntiDrainerGuidePage() {
  return (
    <ToolPageShell
      activePath="/anti-drainer-guide"
      eyebrow="Security Playbook"
      title="How to Protect Against AI Crypto Drainers"
      subtitle="A blunt 4-step operational protocol for surviving AI-crafted phishing lures, stale ERC-20 approvals, and blind-signing traps — without giving up DeFi."
    >
      <section className="space-y-4">
        {STEPS.map((item) => (
          <div key={item.step} className="neu-card-sm p-6 border border-white/60 flex flex-col sm:flex-row gap-4 sm:gap-6">
            <div className="flex items-center sm:flex-col sm:items-center gap-3 shrink-0">
              <div className="w-11 h-11 rounded-full neu-pill-inset flex items-center justify-center text-slate-900">
                {item.icon}
              </div>
              <span className="text-[11px] font-black tracking-widest text-slate-500">
                STEP {item.step}
              </span>
            </div>
            <div className="space-y-2">
              <h2 className="text-base font-black text-slate-900">{item.title}</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.body}</p>
              <Link
                href={item.ctaHref}
                className="inline-flex items-center text-xs font-black text-slate-900 underline underline-offset-4 hover:opacity-75 pt-1"
              >
                {item.ctaLabel}
              </Link>
            </div>
          </div>
        ))}
      </section>

      <section className="neu-card p-6 sm:p-8 border border-white/60 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-1.5 text-center sm:text-left">
          <h2 className="text-lg font-black text-slate-900">Stop exposing your main vault</h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
            Spawn a fresh client-side burner wallet in 2 seconds with zero signup, AES-256 encrypted keys, pre-sign simulation, and GoPlus risk checks built in.
          </p>
        </div>
        <Link
          href="/"
          className="px-6 py-3.5 rounded-full bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 shrink-0 hover:opacity-90"
        >
          Spawn Burner Wallet
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>
    </ToolPageShell>
  );
}
