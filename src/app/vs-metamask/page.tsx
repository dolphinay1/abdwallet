import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, Check, Minus } from 'lucide-react';
import { ToolPageShell } from '@/components/tools/ToolPageShell';

export const metadata: Metadata = {
  title: 'ABD Wallet vs MetaMask & Rabby — When to Use a Burner Wallet',
  description:
    'Honest comparison of ABD Wallet (disposable browser burner wallet) vs MetaMask/Rabby (daily extensions) vs Ledger/Safe (cold vaults). Compare blast radius, swap fees, simulation, and privacy.',
  alternates: { canonical: '/vs-metamask' },
};

const ROWS: Array<{
  feature: string;
  abd: string;
  extension: string;
  hardware: string;
}> = [
  {
    feature: 'Primary Role',
    abd: 'Isolated disposable session / firewall',
    extension: 'Daily portfolio & active DeFi',
    hardware: 'Long-term cold storage & treasury',
  },
  {
    feature: 'Install / Signup',
    abd: 'None — instant in browser (2s)',
    extension: 'Browser extension install required',
    hardware: 'Physical device or multisig setup',
  },
  {
    feature: 'Blast Radius on Drainer',
    abd: 'Only that session wallet ($0 idle)',
    extension: 'Entire hot balance + old approvals',
    hardware: 'Protected unless blind-signed',
  },
  {
    feature: 'Standard Same-Chain Send Fee',
    abd: '0% (network gas only)',
    extension: '0% (network gas only)',
    hardware: '0% (network gas only)',
  },
  {
    feature: 'Built-in Swap / Bridge Fee',
    abd: '0.40% via LI.FI (0% on zkSync Era)*',
    extension: 'MetaMask 0.875% · Phantom 0.85%',
    hardware: 'Varies by integrated provider',
  },
  {
    feature: 'Pre-Sign Protection',
    abd: 'Alchemy tx simulation + GoPlus scan',
    extension: 'Built-in (Rabby) / basic alerts',
    hardware: 'Clear/blind signing on device',
  },
  {
    feature: 'Open Source',
    abd: 'Yes (Apache 2.0 on GitHub)',
    extension: 'Rabby yes · MetaMask source-available',
    hardware: 'Safe yes · Ledger firmware partial',
  },
  {
    feature: 'WalletConnect v2 + Ledger',
    abd: 'Supported natively',
    extension: 'Supported natively',
    hardware: 'Native signer',
  },
];

export default function VsMetamaskPage() {
  return (
    <ToolPageShell
      activePath="/vs-metamask"
      eyebrow="Honest Wallet Comparison"
      title="ABD Wallet vs MetaMask & Rabby"
      subtitle="ABD Wallet is not meant to replace your hardware vault or daily portfolio. It sits in front of them as a zero-signup disposable firewall for unfamiliar dApps, mints, and airdrops."
    >
      <section className="neu-card p-4 sm:p-6 border border-white/60 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[600px]">
          <thead>
            <tr className="border-b border-slate-300/70">
              <th className="py-3 px-3 text-[11px] font-black uppercase tracking-wider text-slate-600">
                Capability
              </th>
              <th className="py-3 px-3 text-[11px] font-black uppercase tracking-wider text-slate-950">
                ABD Wallet (Burner)
              </th>
              <th className="py-3 px-3 text-[11px] font-black uppercase tracking-wider text-slate-600">
                MetaMask / Rabby
              </th>
              <th className="py-3 px-3 text-[11px] font-black uppercase tracking-wider text-slate-600">
                Ledger / Safe Vault
              </th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {ROWS.map((row) => (
              <tr key={row.feature} className="border-b border-slate-200/70 last:border-b-0">
                <td className="py-3.5 px-3 font-black text-slate-900">{row.feature}</td>
                <td className="py-3.5 px-3 font-semibold text-slate-900 bg-white/40">{row.abd}</td>
                <td className="py-3.5 px-3 text-slate-600">{row.extension}</td>
                <td className="py-3.5 px-3 text-slate-600">{row.hardware}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[11px] text-slate-500 mt-3 px-3">
          * Same-chain + same-token transfers are explicitly blocked from routing through LI.FI in ABD Wallet so standard transfers stay 0%.
        </p>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="neu-card-sm p-6 border border-white/60 space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900">
            <Check className="w-4 h-4" />
            Use ABD Wallet when
          </div>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed list-disc pl-4">
            <li>Claiming an airdrop, testing a brand-new contract, or minting from an unverified link.</li>
            <li>Keeping your primary MetaMask/Rabby history and approvals isolated from a one-off session.</li>
            <li>Working from a fresh browser where you do not want to install an extension or create an account.</li>
            <li>Running a quick cross-chain Sweep and Burn back to your cold vault when finished.</li>
          </ul>
        </div>
        <div className="neu-card-sm p-6 border border-white/60 space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900">
            <Minus className="w-4 h-4" />
            When NOT to use ABD Wallet
          </div>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed list-disc pl-4">
            <li>Long-term cold storage of meaningful savings — keep those funds on a Ledger or Safe multisig.</li>
            <li>Recovering a session you closed without backing up the seed phrase — RAM sessions are intentionally ephemeral.</li>
            <li>High-trust daily positions you expect to manage for months without writing down recovery words.</li>
          </ul>
        </div>
      </section>

      <section className="neu-card p-6 sm:p-8 border border-white/60 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-1.5 text-center sm:text-left">
          <h2 className="text-base font-black text-slate-900 inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            Use both together for zero blast radius
          </h2>
          <p className="text-xs text-slate-600 max-w-xl">
            Keep real balances in your hardware vault or Safe. Spawn an isolated ABD Wallet session for untrusted interactions, then sweep back when done.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
          <Link
            href="/"
            className="px-5 py-3 rounded-full bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90"
          >
            Spawn Burner
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/anti-drainer-guide"
            className="px-4 py-3 rounded-full neu-pill-inset text-xs font-black text-slate-800 hover:bg-white/60"
          >
            Anti-Drainer Guide →
          </Link>
        </div>
      </section>
    </ToolPageShell>
  );
}
