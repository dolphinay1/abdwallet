import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck, Lock, Terminal, Bug, ArrowRight } from 'lucide-react';
import { ToolPageShell } from '@/components/tools/ToolPageShell';

export const metadata: Metadata = {
  title: 'Security Architecture, Pentest Verification & Bug Bounty',
  description:
    'Verify ABD Wallet cryptographic architecture: 128-bit Web Crypto CSPRNG, PBKDF2 600k + AES-256-GCM AAD vaults, SSRF-blocked proxy, fail-closed entropy, and open-source audit commands.',
  alternates: { canonical: '/security' },
};

const CONTROLS = [
  {
    icon: <Lock className="w-5 h-5" />,
    title: 'Zero Plaintext Storage & Fail-Closed CSPRNG',
    detail:
      'Mnemonics and keys are derived via window.crypto.getRandomValues and fail closed if CSPRNG is unavailable. Saved vaults require an explicit passphrase (PBKDF2 600,000 iterations, random 16-byte salt, AES-256-GCM with shard AAD). Public IDs are never used as encryption keys.',
  },
  {
    icon: <ShieldCheck className="w-5 h-5" />,
    title: 'RAM Vault Key Rotation & Inactivity Shredding',
    detail:
      'Ephemeral session keys live only in browser RAM, scattered across memory fragments with decoy bytes, rotating every 60s, auto-wiping after 5m inactivity or 30m max session lifetime.',
  },
  {
    icon: <Terminal className="w-5 h-5" />,
    title: 'SSRF-Hardened Edge Proxy & Pre-Sign Guardrails',
    detail:
      'Server routes only process public addresses, calldata, and whitelisted RPC targets while blocking RFC 1918, loopback, cloud metadata (169.254.169.254), and HTTP redirects. Pre-sign eth_call simulation and GoPlus/Honeypot scans warn before signing.',
  },
  {
    icon: <Bug className="w-5 h-5" />,
    title: 'Automated Negative Tests & Responsible Disclosure',
    detail:
      'Continuous automated Vitest penetration checks verify CSPRNG fail-closed guards, passphrase enforcement, unauthorized-host flags, and SSRF rejections before every Cloudflare deployment.',
  },
];

export default function SecurityPage() {
  return (
    <ToolPageShell
      activePath="/security"
      eyebrow="Verifiable Client-Side Security · OWASP WWSVS Aligned"
      title="Security Model & Verification Proof"
      subtitle="Do not trust promises in crypto — inspect the browser memory model, verify open-source code, and run our negative security test suite yourself."
    >
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {CONTROLS.map((c) => (
          <div key={c.title} className="neu-card-sm p-6 border border-white/60 space-y-2.5">
            <div className="w-9 h-9 rounded-full neu-pill-inset flex items-center justify-center text-slate-800">
              {c.icon}
            </div>
            <h2 className="text-sm font-black text-slate-900">{c.title}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{c.detail}</p>
          </div>
        ))}
      </section>

      <section className="neu-card p-6 sm:p-8 border border-white/60 space-y-4">
        <h2 className="text-base font-black text-slate-900">Verify Locally in 60 Seconds</h2>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          Clone the repository and execute the automated security, entropy, SSRF, and vault hardening test suite, or inspect your browser DevTools Network tab to verify zero private key egress:
        </p>
        <pre className="neu-inset p-4 text-[11px] font-mono text-slate-900 overflow-x-auto">
{`git clone https://github.com/dolphinay1/abdwallet.git
cd abdwallet && npm ci
npx tsc --noEmit && npm test`}
        </pre>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
          <span className="text-slate-600 font-semibold">
            Report security findings privately: <code className="font-mono font-bold text-slate-900">security@abdwallet.com</code>
          </span>
          <Link
            href="/"
            className="px-4 py-2 rounded-full bg-[#181B22] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5"
          >
            Launch Verified App
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    </ToolPageShell>
  );
}
