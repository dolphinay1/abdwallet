import React from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, Github } from 'lucide-react';
import { AbdLogo } from '@/components/AbdLogo';

const NAV_ITEMS = [
  { href: '/burner-wallet', label: 'Burner Wallet' },
  { href: '/token-scanner', label: 'Token Scanner' },
  { href: '/approval-checker', label: 'Approval Checker' },
  { href: '/seed-generator', label: 'Seed Generator' },
  { href: '/security', label: 'Security' },
  { href: '/for-teams', label: 'For Teams' },
] as const;

interface ToolPageShellProps {
  activePath: (typeof NAV_ITEMS)[number]['href'] | '/privacy' | '/vs-metamask' | '/anti-drainer-guide';
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function ToolPageShell({
  activePath,
  eyebrow,
  title,
  subtitle,
  children,
}: ToolPageShellProps) {
  return (
    <div className="min-h-screen w-full bg-[#e4e6ee] text-[#23262b] font-sans">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <header className="neu-card-sm px-5 py-4 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4 border border-white/60">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="ABD Wallet Home">
              <AbdLogo width={120} className="hover:scale-[1.03]" />
            </Link>
            <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full neu-pill-inset text-[10px] font-bold uppercase tracking-[0.1em] text-slate-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              Anonymous · Burner · Disposable
            </span>
          </div>

          <nav aria-label="Public tools" className="flex flex-wrap items-center justify-center gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = item.href === activePath;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-[#181B22] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-950 neu-pill-inset'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider bg-[#181B22] text-white hover:opacity-90 transition-opacity"
            >
              Launch Wallet
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </nav>
        </header>

        <section className="mb-8 text-center sm:text-left">
          <p className="text-[11px] font-black uppercase tracking-[0.16em] text-slate-600 mb-2">
            {eyebrow}
          </p>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[#23262b] mb-3">
            {title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        </section>

        <main className="space-y-8">{children}</main>

        <footer className="mt-12 pt-6 border-t border-slate-300/60 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <p className="font-semibold">
            ABD Wallet — Non-Custodial Client-Side Security · EVM, Bitcoin, Solana, TRON, Sui +8 Chains
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 font-bold">
            <a
              href="https://github.com/dolphinay1/abdwallet"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-slate-950 underline underline-offset-2"
            >
              <Github className="w-3.5 h-3.5" />
              Open Source
            </a>
            <a
              href="https://x.com/abdwallet"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-950"
            >
              X (@abdwallet)
            </a>
            <Link href="/vs-metamask" className="hover:text-slate-950">
              vs MetaMask
            </Link>
            <Link href="/anti-drainer-guide" className="hover:text-slate-950">
              Anti-Drainer Guide
            </Link>
            <Link href="/privacy" className="hover:text-slate-950">
              Privacy
            </Link>
            <Link href="/" className="hover:text-slate-950">
              Open App
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
